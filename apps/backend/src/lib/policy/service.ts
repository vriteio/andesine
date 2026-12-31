import {
  workspaces,
  type DatabaseTransaction,
  type DatabaseClient
} from "@andesine/server/database";
import { getEffectivePlan } from "#backend/lib/billing";
import { db } from "#backend/lib/adapters";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { runWithWebhookActor } from "@andesine/server/webhooks/recording";
import type { WebhookActor } from "@andesine/contracts/webhooks";
import {
  type CollectionAction,
  type EntryAction,
  type AuthorizationRequirements
} from "@andesine/contracts/permissions";
import {
  loadAuthorizedCollectionTree,
  type AuthorizedCollectionTree
} from "./authorized-collection-tree";
import { assertAuthorizationRequirements } from "./permissions";
import { getActorMemberID, getOnlyEntryID, type SessionData } from "./session";
import { assertNoActiveSchemaMigration } from "./schema-migration";

interface AuthorizedServiceInput {
  auth: SessionData;
  skipAuthorization?: AuthorizationScope;
}

interface AuthorizationScope {
  auth: SessionData;
  database: DatabaseClient;
  workspaceID: ReturnType<typeof toUUID>;
}

interface CollectionActionRequirement {
  action: CollectionAction;
  collectionID?: string | null;
}

interface EntryActionRequirement {
  action: EntryAction;
  collectionID?: string | null;
  entryID?: string;
}

interface ServiceAuthorizationActions {
  collections?: CollectionActionRequirement[];
  entries?: EntryActionRequirement[];
}

interface ServiceResolveContext<Input> {
  auth: SessionData;
  database: Database;
  input: Input;
  workspaceID: ReturnType<typeof toUUID>;
}

interface AuthorizedServiceContext<Input, Resolved> extends ServiceResolveContext<Input> {
  authorizationScope: AuthorizationScope;
  resolved: Resolved;
}

interface AuthorizedTreeServiceContext<Input, Resolved> extends AuthorizedServiceContext<
  Input,
  Resolved
> {
  authorization: AuthorizedCollectionTree;
}

interface InternalAuthorizedServiceContext<Input, Resolved> extends AuthorizedServiceContext<
  Input,
  Resolved
> {
  authorization?: AuthorizedCollectionTree;
}

interface WorkspaceServiceContext<Input> {
  database: Database;
  input: Input;
  workspaceID: ReturnType<typeof toUUID>;
}

interface WithAuthorizationOptions<Input, Resolved> {
  actions?: (context: { input: Input; resolved: Resolved }) => ServiceAuthorizationActions;
  permissions?:
    AuthorizationRequirements | ((input: Input) => AuthorizationRequirements | undefined);
  plan?: "pro" | ((input: Input) => "pro" | undefined);
  includeDeleted?: boolean;
  resolve?: (context: ServiceResolveContext<Input>) => Promise<Resolved>;
  transaction?: TransactionMode;
  tree?: boolean;
}

interface WithAuthorizationTreeOptions<Input, Resolved> extends WithAuthorizationOptions<
  Input,
  Resolved
> {
  tree: true;
}

interface WithAuthorizationActionOptions<Input, Resolved> extends WithAuthorizationOptions<
  Input,
  Resolved
> {
  actions: (context: { input: Input; resolved: Resolved }) => ServiceAuthorizationActions;
  tree?: false;
}

interface WithoutAuthorizationTreeOptions<Input, Resolved> extends WithAuthorizationOptions<
  Input,
  Resolved
> {
  actions?: undefined;
  tree?: false;
}

interface WithWorkspaceOptions {
  transaction?: Exclude<TransactionMode, "locked-workspace">;
}

type Database = DatabaseTransaction;
type TransactionMode = "atomic" | "locked-workspace" | "snapshot";

const activeAuthorizationScopes = new WeakSet<AuthorizationScope>();
const workspaceQueues = new Map<string, Promise<unknown>>();

const isSameEntry = (entryID: string | undefined, otherID: string): boolean => {
  return Boolean(entryID) && toUUID(entryID!) === toUUID(otherID);
};
/** With access to one entry, every requirement must name it. */
const assertEntryScope = (auth: SessionData, actions?: ServiceAuthorizationActions): void => {
  const onlyEntryID = getOnlyEntryID(auth);

  if (!onlyEntryID) return;

  const isInScope =
    Boolean(actions?.entries?.length) &&
    !actions?.collections?.length &&
    actions?.entries?.every(({ entryID }) => isSameEntry(entryID, onlyEntryID));

  if (!isInScope) throw new ORPCError("NOT_FOUND");
};
/** Comments on other entries could show content to people who can't read it. */
const assertAssistantComments = (
  { assistant }: SessionData,
  actions?: ServiceAuthorizationActions
): void => {
  if (!assistant?.entryID) return;

  const { entryID: runEntryID } = assistant;
  const commentsElsewhere = actions?.entries?.some(({ action, entryID }) => {
    return action.startsWith("comment:") && !isSameEntry(entryID, runEntryID);
  });

  if (commentsElsewhere) {
    throw new ORPCError("FORBIDDEN", {
      message: "The assistant can only comment on the entry of its run"
    });
  }
};
const assertPlan = <Input>(
  auth: SessionData,
  input: Input,
  requiredPlan?: WithAuthorizationOptions<Input, unknown>["plan"]
): void => {
  const plan = typeof requiredPlan === "function" ? requiredPlan(input) : requiredPlan;

  if (!plan || getEffectivePlan(auth.subscriptionPlan) === plan) return;

  throw new ORPCError("FORBIDDEN", {
    message: "This action requires an Andesine Pro subscription",
    data: {
      requiredPlan: "pro",
      hints: ["Ask a workspace administrator to check the subscription plan."]
    }
  });
};
/** Runs a workspace's locked transactions one by one, so waiting ones don't use up the pool. */
const runInWorkspaceQueue = <Result>(
  workspaceID: string,
  run: () => Promise<Result>
): Promise<Result> => {
  const previous = workspaceQueues.get(workspaceID) ?? Promise.resolve();
  const result = previous.then(run, run);
  const clear = () => {
    if (workspaceQueues.get(workspaceID) === result) workspaceQueues.delete(workspaceID);
  };

  workspaceQueues.set(workspaceID, result);
  result.then(clear, clear);

  return result;
};
const lockWorkspace = async (
  database: DatabaseTransaction,
  workspaceID: ReturnType<typeof toUUID>
): Promise<void> => {
  const [workspace] = await database
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceID))
    .for("update");

  if (!workspace) throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });
};
/** Principals without a membership have no actor. */
const getWebhookActor = (auth: SessionData): WebhookActor | null => {
  if (auth.type === "extension" && auth.extension) {
    return { type: "extension", extensionID: auth.extension.extensionID };
  }

  if (auth.type === "key" && auth.key) return { type: "key", keyID: auth.key.keyID };

  if (auth.type === "oauth" && auth.oauth?.memberID) {
    return {
      type: "app",
      memberID: auth.oauth.memberID,
      clientID: auth.oauth.clientID,
      // Registered names have no length limit; the webhook actor schema does.
      name: (auth.oauth.clientName ?? auth.oauth.clientID).slice(0, 200)
    };
  }

  const memberID = getActorMemberID(auth);

  return memberID ? { type: "member", memberID } : null;
};
function withAuthorization<Input, Resolved = undefined, Result = void>(
  options: WithAuthorizationTreeOptions<Input, Resolved>,
  handler: (context: AuthorizedTreeServiceContext<Input, Resolved>) => Promise<Result>
): (serviceInput: Input & AuthorizedServiceInput) => Promise<Result>;
function withAuthorization<Input, Resolved = undefined, Result = void>(
  options:
    | WithAuthorizationActionOptions<Input, Resolved>
    | WithoutAuthorizationTreeOptions<Input, Resolved>,
  handler: (context: AuthorizedServiceContext<Input, Resolved>) => Promise<Result>
): (serviceInput: Input & AuthorizedServiceInput) => Promise<Result>;
function withAuthorization<Input, Resolved = undefined, Result = void>(
  options: WithAuthorizationOptions<Input, Resolved>,
  handler: (context: never) => Promise<Result>
): (serviceInput: Input & AuthorizedServiceInput) => Promise<Result> {
  const executeHandler = handler as (
    context: InternalAuthorizedServiceContext<Input, Resolved>
  ) => Promise<Result>;

  const runService = async (serviceInput: Input & AuthorizedServiceInput): Promise<Result> => {
    const { auth, skipAuthorization, ...rawInput } = serviceInput;
    const input = rawInput as Input;
    const workspaceID = toUUID(auth.workspaceID);
    const skipsAuthorization = Boolean(skipAuthorization);

    const permissions =
      typeof options.permissions === "function" ? options.permissions(input) : options.permissions;

    if (
      skipAuthorization &&
      (!activeAuthorizationScopes.has(skipAuthorization) ||
        skipAuthorization.auth !== auth ||
        skipAuthorization.workspaceID !== workspaceID)
    ) {
      throw new ORPCError("INTERNAL_SERVER_ERROR", {
        message: "Invalid authorization scope"
      });
    }

    // Checked by the operation; assertEntryScope limits visitors to their entry.
    const isVisitorWithoutRequirements = Boolean(auth.visitor) && !permissions;

    if (!skipsAuthorization && !isVisitorWithoutRequirements) {
      assertAuthorizationRequirements(auth, permissions);
    }

    if (!skipsAuthorization) {
      assertPlan(auth, input, options.plan);
    }

    const execute = async (
      databaseClient: DatabaseClient,
      existingScope?: AuthorizationScope
    ): Promise<Result> => {
      const database = databaseClient as Database;
      const resolved = options.resolve
        ? await options.resolve({ auth, database, input, workspaceID })
        : (undefined as Resolved);
      const actions = skipsAuthorization ? undefined : options.actions?.({ input, resolved });

      if (!skipsAuthorization) {
        assertEntryScope(auth, actions);
        assertAssistantComments(auth, actions);
      }

      const needsTree = options.tree || actions !== undefined;
      const authorization = needsTree
        ? await loadAuthorizedCollectionTree({
            auth,
            database: databaseClient,
            includeDeleted: options.includeDeleted
          })
        : undefined;
      const authorizationScope =
        existingScope ||
        ({ auth, database: databaseClient, workspaceID } satisfies AuthorizationScope);
      const ownsAuthorizationScope = !existingScope;

      if (actions && !authorization) {
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Authorization tree was not loaded"
        });
      }

      for (const requirement of actions?.collections || []) {
        authorization?.assertCollectionAction(requirement.collectionID, requirement.action);
      }

      for (const requirement of actions?.entries || []) {
        authorization?.assertEntryAction(requirement.collectionID, requirement.action);
      }

      await assertNoActiveSchemaMigration(databaseClient, workspaceID, actions);

      if (ownsAuthorizationScope) {
        activeAuthorizationScopes.add(authorizationScope);
      }

      try {
        return await executeHandler({
          auth,
          authorization,
          authorizationScope,
          database,
          input,
          resolved,
          workspaceID
        });
      } finally {
        if (ownsAuthorizationScope) {
          activeAuthorizationScopes.delete(authorizationScope);
        }
      }
    };

    if (skipAuthorization) {
      return execute(skipAuthorization.database, skipAuthorization);
    }

    if (!options.transaction) return execute(db);

    if (options.transaction === "locked-workspace") {
      return runInWorkspaceQueue(workspaceID, () => {
        return db.transaction(async (transaction) => {
          await lockWorkspace(transaction, workspaceID);

          return execute(transaction);
        });
      });
    }

    return db.transaction(
      execute,
      options.transaction === "snapshot" ? { isolationLevel: "repeatable read" } : undefined
    );
  };

  // Webhook events name the actor; an extension's own webhooks skip its changes.
  return (serviceInput: Input & AuthorizedServiceInput): Promise<Result> => {
    return runWithWebhookActor(getWebhookActor(serviceInput.auth), () => runService(serviceInput));
  };
}
const withExplicitWorkspace = <Input, Result = void>(
  options: WithWorkspaceOptions,
  handler: (context: WorkspaceServiceContext<Input>) => Promise<Result>
) => {
  return async (serviceInput: Input & { workspaceID: string }): Promise<Result> => {
    const { workspaceID: rawWorkspaceID, ...rawInput } = serviceInput;
    const input = rawInput as Input;
    const workspaceID = toUUID(rawWorkspaceID);
    const execute = (databaseClient: DatabaseClient) => {
      return handler({ database: databaseClient as Database, input, workspaceID });
    };

    if (options.transaction) {
      return db.transaction(
        execute,
        options.transaction === "snapshot" ? { isolationLevel: "repeatable read" } : undefined
      );
    }

    return execute(db);
  };
};
const withPublicWorkspace = withExplicitWorkspace;
const withSystemWorkspace = withExplicitWorkspace;

export { withAuthorization, withPublicWorkspace, withSystemWorkspace };
export type {
  AuthorizedServiceContext,
  AuthorizedServiceInput,
  AuthorizedTreeServiceContext,
  AuthorizationScope,
  ServiceAuthorizationActions,
  ServiceResolveContext,
  WorkspaceServiceContext
};
