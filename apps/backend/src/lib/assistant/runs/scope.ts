import { entryShares, memberships, workspaces } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import { canReadEntry, loadReaderAuthorizations } from "#backend/lib/notifications";
import {
  type AssistantAuthorization,
  loadAuthorizedCollectionTree,
  type SessionData
} from "#backend/lib/policy";
import { isShareKindEnabled } from "#backend/lib/shares";

interface RunScopeInput {
  workspaceID: string;
  entryID: string;
  collectionID: string | null;
  memberID: string;
}
interface RunScope extends Pick<
  AssistantAuthorization,
  "readableCollectionIDs" | "entryOnly" | "canSaveNotes"
> {
  canReadMore: boolean;
}

const hasActiveShare = async (workspaceID: string, entryID: string): Promise<boolean> => {
  const [share] = await db
    .select({ id: entryShares.id })
    .from(entryShares)
    .innerJoin(workspaces, eq(workspaces.id, entryShares.workspaceID))
    .where(
      and(
        eq(entryShares.workspaceID, workspaceID),
        eq(entryShares.entryID, entryID),
        or(isNull(entryShares.expiresAt), gt(entryShares.expiresAt, new Date())),
        isShareKindEnabled
      )
    )
    .limit(1);

  return Boolean(share);
};
/** What all readers of the entry's threads can read, as they all see the answer. */
const loadRunScope = async (input: RunScopeInput): Promise<RunScope> => {
  const [people, entryOnly] = await Promise.all([
    db
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(eq(memberships.workspaceID, input.workspaceID), isNull(memberships.deactivatedAt))
      ),
    hasActiveShare(input.workspaceID, input.entryID)
  ]);
  const authorizations = await loadReaderAuthorizations(
    input.workspaceID,
    people.map(({ id }) => id)
  );
  const invoker = authorizations.get(toUUID(input.memberID));

  if (!invoker || !canReadEntry(invoker, input.collectionID)) throw new ORPCError("NOT_FOUND");

  // Members without collection grants share a tree.
  const readers = [...new Set(authorizations.values())].filter((authorization) => {
    return canReadEntry(authorization, input.collectionID);
  });
  const entryCollection = invoker.collections.find(({ id }) => {
    return toUUID(id) === (input.collectionID ?? toUUID(invoker.rootID));
  });
  const lineage = entryCollection ? [...entryCollection.ancestors, entryCollection.id] : [];

  if (entryOnly) {
    return {
      readableCollectionIDs: entryCollection ? [entryCollection.id] : [],
      entryOnly,
      canSaveNotes: false,
      canReadMore: true
    };
  }

  // Guests can see names of parent collections in quoted paths.
  const readable = invoker.collections.filter(({ id }) => {
    const boundaryID = invoker.getRestrictedBoundaryID(id);
    const isOtherRestricted = boundaryID !== undefined && !lineage.includes(boundaryID);

    return !isOtherRestricted && readers.every((reader) => reader.canEntry(id, "entry:read"));
  });
  const invokerReadable = invoker.collections.filter(({ id }) => {
    return invoker.canEntry(id, "entry:read");
  });

  return {
    readableCollectionIDs: readable.map(({ id }) => id),
    entryOnly,
    canSaveNotes: Boolean(
      entryCollection && invoker.getRestrictedBoundaryID(entryCollection.id) === undefined
    ),
    canReadMore: invokerReadable.length > readable.length
  };
};
/** What all members can read, as they all see what the run saves. */
const loadConversationScope = async (auth: SessionData): Promise<RunScope> => {
  const authorization = await loadAuthorizedCollectionTree({ auth });
  const readable = authorization.collections.filter(({ id }) => {
    return authorization.getRestrictedBoundaryID(id) === undefined;
  });
  const canReadMore = readable.length < authorization.collections.length;

  return {
    readableCollectionIDs: canReadMore ? readable.map(({ id }) => id) : undefined,
    entryOnly: false,
    canSaveNotes: true,
    canReadMore
  };
};

export { loadConversationScope, loadRunScope };
