import {
  type AssistantPromptKind,
  type OnboardingStep,
  type WorkspaceTemplate
} from "@andesine/contracts/entities";
import { toUserID, toWorkspaceID } from "@andesine/contracts/primitives";
import {
  apiKeys,
  assistantConversations,
  assistantMessages,
  assistantPrompts,
  collections,
  comments,
  type DatabaseClient,
  entries,
  entryVersionActivity,
  entryVersionActivityContributors,
  entryVersionContributors,
  entryVersions,
  extensions,
  extensionStorage,
  invitations,
  oauthConsents,
  publishingSnapshotEntries,
  schemaVersions,
  users,
  workspaces
} from "@andesine/server/database";
import { and, eq, exists, gt, isNull, like, or, sql, type SQL } from "drizzle-orm";
import { incrementWithExpiry, redis } from "#backend/lib/adapters";
import { analyticsEnabled, capture } from "#backend/lib/analytics";
import { loadHiddenScope } from "#backend/lib/content";
import { AGENT_RULES_COLLECTION_NAME } from "./templates/central-hub";

interface TemplateSteps {
  required: OnboardingStep[];
  optional: OnboardingStep[];
}
interface OnboardingMember {
  workspaceID: string;
  membershipID: string;
  userID: string;
}
interface EditedEntries {
  created: boolean;
  agentRule: boolean;
}
interface OnboardingStepState {
  step: OnboardingStep;
  optional: boolean;
  done: boolean;
  skipped: boolean;
  prompted: boolean;
  promptShown: boolean;
}
interface Onboarding {
  template: WorkspaceTemplate;
  steps: OnboardingStepState[];
  restarted: boolean;
  /** Whether the app can still bring up steps by itself. */
  prompting: boolean;
}
interface StepEvent {
  name: "onboarding_step_completed" | "onboarding_step_skipped" | "onboarding_finished";
  key: string;
  step?: OnboardingStep;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const PROMPTS_DURATION_MS = DAY_MS;
const CHECKLIST_DURATION_MS = 7 * DAY_MS;
const PAGES_EXTENSION_NAME = "andesine/pages";
const BASIC_STEPS: OnboardingStep[] = [
  "write_line",
  "accept_suggestion",
  "add_block",
  "ask_assistant",
  "open_palette",
  "new_entry",
  "edit_entry"
];
const TEMPLATE_STEPS: Record<WorkspaceTemplate, TemplateSteps> = {
  docs: { required: [], optional: ["create_site", "publish"] },
  knowledge_base: {
    required: ["add_collection", "ask_content"],
    optional: ["edit_schema", "invite"]
  },
  headless_cms: { required: ["edit_schema"], optional: ["publish", "create_api_key"] },
  central_hub: { required: ["write_rule"], optional: ["connect_agent"] },
  guide: {
    required: ["add_collection", "comment"],
    optional: ["edit_schema", "publish", "invite"]
  }
};
const ASSISTANT_STEPS: OnboardingStep[] = ["accept_suggestion", "ask_assistant", "ask_content"];

const isEditedBy = (
  database: DatabaseClient,
  { membershipID }: OnboardingMember,
  since: Date
): SQL | undefined => {
  return or(
    exists(
      database
        .select({ id: entryVersionActivity.entryID })
        .from(entryVersionActivity)
        .innerJoin(
          entryVersionActivityContributors,
          eq(entryVersionActivityContributors.entryID, entryVersionActivity.entryID)
        )
        .where(
          and(
            eq(entryVersionActivity.entryID, entries.id),
            eq(entryVersionActivityContributors.membershipID, membershipID),
            gt(entryVersionActivity.lastChangedAt, since)
          )
        )
    ),
    exists(
      database
        .select({ id: entryVersions.id })
        .from(entryVersions)
        .innerJoin(
          entryVersionContributors,
          eq(entryVersionContributors.versionID, entryVersions.id)
        )
        .where(
          and(
            eq(entryVersions.entryID, entries.id),
            eq(entryVersionContributors.membershipID, membershipID),
            gt(entryVersions.createdAt, since)
          )
        )
    )
  );
};
const loadEditedEntries = async (
  database: DatabaseClient,
  member: OnboardingMember,
  startedAt: Date
): Promise<EditedEntries> => {
  const { workspaceID } = member;
  const [rows, scope] = await Promise.all([
    database
      .selectDistinct({
        collectionID: entries.collectionID,
        collectionName: collections.name,
        own: sql<boolean>`${entries.createdAt} > greatest(${workspaces.templateAppliedAt}, ${startedAt.toISOString()}::timestamptz)`,
        edited: sql<boolean>`${isEditedBy(database, member, startedAt)}`
      })
      .from(entries)
      .innerJoin(workspaces, eq(workspaces.id, entries.workspaceID))
      .leftJoin(collections, eq(collections.id, entries.collectionID))
      .where(
        and(
          eq(entries.workspaceID, workspaceID),
          isNull(entries.deletedAt),
          or(gt(entries.createdAt, startedAt), isEditedBy(database, member, startedAt))
        )
      ),
    loadHiddenScope(database, workspaceID)
  ]);
  const visible = rows.filter(({ collectionID }) => !scope.getHiddenCollection(collectionID));

  return {
    created: visible.some(({ own }) => own),
    // Renamed collections don't count.
    agentRule: visible.some(({ collectionName, edited }) => {
      return edited && collectionName === AGENT_RULES_COLLECTION_NAME;
    })
  };
};
const loadOnboarding = async (
  database: DatabaseClient,
  member: OnboardingMember,
  assistantConfigured: boolean,
  maxAge = CHECKLIST_DURATION_MS
): Promise<Onboarding | null> => {
  const { workspaceID, membershipID, userID } = member;
  const [[workspace], prompts] = await Promise.all([
    database
      .select({
        template: workspaces.template,
        templateAppliedAt: workspaces.templateAppliedAt,
        assistantEnabled: workspaces.assistantEnabled,
        textSuggestions: users.textSuggestions
      })
      .from(workspaces)
      .innerJoin(users, eq(users.id, userID))
      .where(eq(workspaces.id, workspaceID)),
    database.select().from(assistantPrompts).where(eq(assistantPrompts.membershipID, membershipID))
  ]);
  const { templateAppliedAt, assistantEnabled, textSuggestions } = workspace ?? {};
  const restart = prompts.find(({ kind }) => kind === "checklist");
  const startedAt = restart?.shownAt ?? templateAppliedAt;
  const template = workspace?.template ?? "guide";
  const isDismissed = (kind: AssistantPromptKind) => {
    return prompts.some((prompt) => prompt.kind === kind && prompt.dismissedAt);
  };

  if (!startedAt || isDismissed("checklist")) return null;

  const age = Date.now() - startedAt.getTime();
  const isSelfGuided = prompts.some(({ kind }) => kind === "self_guided");
  const isPrompting = age <= PROMPTS_DURATION_MS && !isSelfGuided;

  if (age > maxAge) return null;

  const hasAsked = (condition?: SQL) => {
    return exists(
      database
        .select({ id: assistantMessages.id })
        .from(assistantMessages)
        .innerJoin(
          assistantConversations,
          eq(assistantConversations.id, assistantMessages.conversationID)
        )
        .where(
          and(
            eq(assistantConversations.membershipID, membershipID),
            eq(assistantMessages.role, "user"),
            gt(assistantMessages.createdAt, startedAt),
            condition
          )
        )
    );
  };
  // Without edit_entry, which only the app records, as opening an entry can also change it.
  const conditions: Partial<Record<OnboardingStep, SQL>> = {
    ask_assistant: hasAsked(),
    publish: exists(
      database
        .select({ id: publishingSnapshotEntries.entryID })
        .from(publishingSnapshotEntries)
        .where(eq(publishingSnapshotEntries.workspaceID, workspaceID))
    ),
    invite: exists(
      database
        .select({ id: invitations.id })
        .from(invitations)
        .where(eq(invitations.workspaceID, workspaceID))
    ),
    ask_content: hasAsked(sql`${assistantMessages.context} -> 'blockIDs' is null`),
    add_collection: exists(
      database
        .select({ id: collections.id })
        .from(collections)
        .where(
          and(
            eq(collections.workspaceID, workspaceID),
            isNull(collections.deletedAt),
            gt(collections.createdAt, startedAt)
          )
        )
    ),
    edit_schema: exists(
      database
        .select({ id: schemaVersions.id })
        .from(schemaVersions)
        .where(
          and(eq(schemaVersions.workspaceID, workspaceID), gt(schemaVersions.createdAt, startedAt))
        )
    ),
    // Pages keeps each site under its collection, e.g. site:col_1.
    create_site: exists(
      database
        .select({ key: extensionStorage.key })
        .from(extensionStorage)
        .innerJoin(extensions, eq(extensions.id, extensionStorage.extensionID))
        .where(
          and(
            eq(extensions.workspaceID, workspaceID),
            eq(extensions.name, PAGES_EXTENSION_NAME),
            like(extensionStorage.key, "site:%")
          )
        )
    ),
    create_api_key: exists(
      database
        .select({ id: apiKeys.id })
        .from(apiKeys)
        .where(and(eq(apiKeys.workspaceID, workspaceID), isNull(apiKeys.extensionID)))
    ),
    comment: exists(
      database
        .select({ id: comments.id })
        .from(comments)
        .where(
          and(
            eq(comments.workspaceID, workspaceID),
            eq(comments.authorID, membershipID),
            gt(comments.createdAt, startedAt)
          )
        )
    ),
    connect_agent: exists(
      database
        .select({ id: oauthConsents.id })
        .from(oauthConsents)
        .where(
          and(
            eq(oauthConsents.userId, userID),
            or(
              eq(oauthConsents.referenceId, "all"),
              sql`${toWorkspaceID(workspaceID)} = any(string_to_array(${oauthConsents.referenceId}, ','))`
            )
          )
        )
    )
  };
  const { required, optional } = TEMPLATE_STEPS[template];
  const steps = [...BASIC_STEPS, ...required, ...optional].filter((step) => {
    if (step === "accept_suggestion" && !textSuggestions) return false;

    return !ASSISTANT_STEPS.includes(step) || (assistantConfigured && assistantEnabled);
  });
  const states = steps.map((step) => {
    const prompt = prompts.find(({ kind }) => kind === step);
    const { acceptedAt, dismissedAt, shownAt } = prompt ?? {};
    // Equal times mark a skipped step.
    const isSkipped = Boolean(acceptedAt) && acceptedAt?.getTime() === dismissedAt?.getTime();

    return {
      step,
      isSkipped,
      isRecorded: Boolean(acceptedAt) && !isSkipped,
      // Equal times mark a step done before its prompt showed.
      promptShown: Boolean(shownAt) && shownAt?.getTime() !== acceptedAt?.getTime()
    };
  });
  const openSteps = states.filter(({ isRecorded }) => !isRecorded).map(({ step }) => step);
  const openConditions = Object.fromEntries(
    openSteps
      .filter((step) => conditions[step])
      .map((step) => [step, sql<boolean>`${conditions[step]}`])
  );
  const needsEntries = openSteps.some((step) => ["new_entry", "write_rule"].includes(step));
  const [edited, [results]] = await Promise.all([
    needsEntries ? loadEditedEntries(database, member, startedAt) : null,
    Object.keys(openConditions).length
      ? database.select(openConditions).from(workspaces).where(eq(workspaces.id, workspaceID))
      : []
  ]);
  const found: Partial<Record<OnboardingStep, boolean>> = {
    ...results,
    new_entry: edited?.created,
    write_rule: edited?.agentRule
  };

  return {
    template,
    restarted: Boolean(restart),
    prompting: isPrompting,
    steps: states.map(({ step, isRecorded, isSkipped, promptShown }) => {
      const isDone = isRecorded || Boolean(found[step]);

      return {
        step,
        optional: optional.includes(step),
        done: isDone || isSkipped,
        skipped: isSkipped && !isDone,
        prompted: isPrompting && !isDismissed(step),
        promptShown
      };
    })
  };
};
const isOnboardingOpen = ({ steps }: Onboarding): boolean => {
  return steps.some(({ done, optional }) => !done && !optional);
};
const trackOnboardingSteps = async (
  database: DatabaseClient,
  member: OnboardingMember,
  onboarding: Onboarding
): Promise<void> => {
  if (!analyticsEnabled || onboarding.restarted) return;

  const getStepNames = (isSkipped: boolean) => {
    return onboarding.steps
      .filter(({ done, skipped }) => done && skipped === isSkipped)
      .map(({ step }) => step);
  };
  const skippedSteps = getStepNames(true);
  const events: StepEvent[] = getStepNames(false).map((step) => {
    return { name: "onboarding_step_completed", key: step, step };
  });

  for (const step of skippedSteps) {
    events.push({ name: "onboarding_step_skipped", key: `${step}:skipped`, step });
  }

  if (!isOnboardingOpen(onboarding)) events.push({ name: "onboarding_finished", key: "finished" });

  const counts = await Promise.all(
    events.map(({ key }) => {
      const redisKey = `analytics:onboarding:${member.membershipID}:${key}`;

      return incrementWithExpiry(redis, redisKey, (CHECKLIST_DURATION_MS + DAY_MS) / 1000);
    })
  );
  const newEvents = events.filter((_, index) => counts[index].count === 1);

  if (!newEvents.length) return;

  const [user] = await database
    .select({ createdAt: users.createdAt })
    .from(users)
    .where(eq(users.id, member.userID));
  const days = Math.floor((Date.now() - user.createdAt.getTime()) / DAY_MS);

  for (const { name, step } of newEvents) {
    const state = onboarding.steps.find((current) => current.step === step);

    capture(name, {
      userID: toUserID(member.userID),
      workspaceID: toWorkspaceID(member.workspaceID),
      properties: {
        ...(step
          ? { step, prompt_shown: state?.promptShown }
          : { skipped_steps: skippedSteps.length }),
        use_case: onboarding.template,
        days_since_signup: days
      }
    });
  }
};

export {
  isOnboardingOpen,
  loadOnboarding,
  PAGES_EXTENSION_NAME,
  PROMPTS_DURATION_MS,
  trackOnboardingSteps
};
export type { Onboarding, OnboardingMember };
