import { entries } from "@andesine/server/database";
import { type WorkspaceEvent } from "@andesine/contracts/events";
import { db } from "#backend/lib/adapters";
import { toUUID } from "@andesine/contracts/primitives";
import { and, eq, inArray } from "drizzle-orm";
import { type EntryAction } from "@andesine/contracts/permissions";
import {
  loadAuthorizedCollectionTree,
  type AuthorizedCollectionTree
} from "./authorized-collection-tree";
import { hasAuthPermission, isGuestAuthorization } from "./permissions";
import type { SessionData } from "./session";

const isRestrictedAuthorizationEvent = (auth: SessionData, event: WorkspaceEvent): boolean => {
  const changesResourceLocation =
    event.action === "collection:move" ||
    event.action === "collection:restore" ||
    event.action === "entry:restore" ||
    (event.action === "entry:move" &&
      // Guests' grants can be on any collection, so any move can change their access.
      (event.data.restrictedBoundaryChanged === true || isGuestAuthorization(auth)));
  const changesRestriction =
    (event.action === "collection:create" && event.data.restricted) ||
    (event.action === "collection:update" && event.data.restricted !== undefined) ||
    event.action === "collection:delete";
  const changesAssignedAccess =
    event.action === "group:delete" ||
    event.action === "group:update" ||
    event.action === "group:members-update" ||
    event.action === "restricted-assignments:update";
  const changesAssignedRole =
    event.action === "role:delete" ||
    (event.action === "role:update" && event.data.permissions !== undefined);

  return (
    !hasAuthPermission(auth, "read:restricted_collections") &&
    (changesResourceLocation || changesRestriction || changesAssignedAccess || changesAssignedRole)
  );
};
const filterEntryIDs = async (
  auth: SessionData,
  authorization: AuthorizedCollectionTree,
  entryIDs: string[],
  action: EntryAction
): Promise<string[]> => {
  if (entryIDs.length === 0) return [];

  const rows = await db
    .select({ collectionID: entries.collectionID, id: entries.id })
    .from(entries)
    .where(
      and(
        eq(entries.workspaceID, toUUID(auth.workspaceID)),
        inArray(entries.id, [...new Set(entryIDs.map(toUUID))])
      )
    );
  const visibleEntryIDs = new Set(
    rows
      .filter(({ collectionID }) => authorization.canEntry(collectionID, action))
      .map(({ id }) => id)
  );

  return entryIDs.filter((entryID) => visibleEntryIDs.has(toUUID(entryID)));
};
const isEntryVisible = async (
  auth: SessionData,
  authorization: AuthorizedCollectionTree,
  entryID: string,
  action: EntryAction
): Promise<boolean> => {
  const visibleEntryIDs = await filterEntryIDs(auth, authorization, [entryID], action);

  return visibleEntryIDs.length === 1;
};
const filterRestrictedWorkspaceEvent = async (
  auth: SessionData,
  event: WorkspaceEvent
): Promise<WorkspaceEvent | null> => {
  const authorization = await loadAuthorizedCollectionTree({ auth, includeDeleted: true });

  // The receiver's own view of the collection, so ancestors they can't see stay out.
  const findCollection = (id: string) => authorization.collections.find((item) => item.id === id);

  if (event.action === "collection:create") {
    const access = authorization.getAccess(event.data.id);
    const collection = findCollection(event.data.id);

    return access && collection ? { ...event, access, data: collection } : null;
  }

  if (event.action === "collection:restore") {
    const access = authorization.getAccess(event.data.collection.id);
    const collection = findCollection(event.data.collection.id);
    const parentID = authorization.canAccessCollection(event.data.parentID)
      ? event.data.parentID
      : (collection?.ancestors[collection.ancestors.length - 1] ?? authorization.rootID);

    return access && collection
      ? { ...event, access, data: { ...event.data, collection, parentID } }
      : null;
  }

  if (event.action === "collection:update" || event.action === "collection:move") {
    if (!authorization.canAccessCollection(event.data.id)) return null;

    if (event.action === "collection:update" && event.data.restricted !== undefined) {
      return { ...event, accessByCollectionID: authorization.toAccessRecord() };
    }

    if (event.action === "collection:update" && event.data.descendants) {
      const descendants = event.data.descendants.filter((id) => {
        return authorization.canAccessCollection(id);
      });

      return { ...event, data: { ...event.data, descendants } };
    }

    return event;
  }

  if (event.action === "collection:delete") {
    const ids = event.data.ids.filter((id) => authorization.canAccessCollection(id));

    return ids.length > 0 ? { ...event, data: { ids } } : null;
  }

  if (event.action === "collection:reorder") {
    if (event.data.parentID && !authorization.canAccessCollection(event.data.parentID)) {
      return null;
    }

    const descendants = event.data.descendants.filter((id) => {
      return authorization.canAccessCollection(id);
    });

    return { ...event, data: { ...event.data, descendants } };
  }

  if (event.action === "entry:create") {
    return authorization.canEntry(event.data.collectionID, "entry:read") ? event : null;
  }

  if (event.action === "entry:restore") {
    return authorization.canEntry(event.data.collectionID, "entry:read") ? event : null;
  }

  if (
    event.action === "entry:update" ||
    event.action === "entry:move" ||
    event.action === "entry:content-reset"
  ) {
    return (await isEntryVisible(auth, authorization, event.data.id, "entry:read")) ? event : null;
  }

  if (
    event.action === "comment-thread:update" ||
    event.action === "comment-thread:delete" ||
    event.action === "assistant-run:update"
  ) {
    return (await isEntryVisible(auth, authorization, event.data.entryID, "entry:read"))
      ? event
      : null;
  }

  if (event.action === "entry:delete") {
    const ids = await filterEntryIDs(auth, authorization, event.data.ids, "entry:read");

    return ids.length > 0 ? { ...event, data: { ids } } : null;
  }

  if (event.action === "version:create" || event.action === "version:update") {
    return (await isEntryVisible(auth, authorization, event.data.entryID, "version:read"))
      ? event
      : null;
  }

  if (event.action === "version:delete") {
    const entryIDs = [...new Set(Object.values(event.data.entryIDsByVersionID))];
    const permittedEntryIDs = new Set(
      await filterEntryIDs(auth, authorization, entryIDs, "version:read")
    );
    const ids = event.data.ids.filter((versionID) => {
      const entryID = event.data.entryIDsByVersionID[versionID];

      return Boolean(entryID && permittedEntryIDs.has(entryID));
    });
    const entryIDsByVersionID = Object.fromEntries(
      ids.map((versionID) => [versionID, event.data.entryIDsByVersionID[versionID]])
    );

    return ids.length > 0 ? { ...event, data: { entryIDsByVersionID, ids } } : null;
  }

  if (event.action === "schema-version:create" || event.action === "schema-version:update") {
    return authorization.canAccessCollection(event.data.collectionID) ? event : null;
  }

  if (
    event.action === "schema:create" ||
    event.action === "schema:update" ||
    event.action === "schema:delete" ||
    event.action === "schema:content-reset"
  ) {
    return authorization.canAccessCollection(event.data.collectionID) ? event : null;
  }

  if (event.action === "schema-migration:update") {
    const collectionIDs = event.data.collectionIDs.filter((collectionID) => {
      return authorization.canAccessCollection(collectionID);
    });

    const moveSourceCollectionID =
      event.data.moveSourceCollectionID &&
      authorization.canAccessCollection(event.data.moveSourceCollectionID)
        ? event.data.moveSourceCollectionID
        : null;

    return collectionIDs.length > 0
      ? { ...event, data: { ...event.data, collectionIDs, moveSourceCollectionID } }
      : null;
  }

  if (event.action === "publishing:collection-update") {
    return authorization.canEntry(event.data.id, "publishing:read") ? event : null;
  }

  if (event.action === "publishing:channel-advance") {
    const entryIDs = await filterEntryIDs(
      auth,
      authorization,
      event.data.entryIDs,
      "publishing:read"
    );
    const collectionIDs = event.data.collectionIDs.filter((collectionID) => {
      return authorization.canEntry(collectionID, "publishing:read");
    });

    return entryIDs.length > 0 || collectionIDs.length > 0
      ? { ...event, data: { ...event.data, collectionIDs, entryIDs } }
      : null;
  }

  if (event.action === "publishing:entries-update") {
    const entryIDs = event.data.entries.map(({ entryID }) => entryID);
    const accessibleEntryIDs = new Set(
      await filterEntryIDs(auth, authorization, entryIDs, "publishing:read")
    );
    const visibleEntries = event.data.entries.filter(({ entryID }) => {
      return accessibleEntryIDs.has(entryID);
    });

    return visibleEntries.length > 0
      ? { ...event, data: { ...event.data, entries: visibleEntries } }
      : null;
  }

  if (event.action === "publishing:entries-content-update") {
    const accessibleEntryIDs = new Set(
      await filterEntryIDs(
        auth,
        authorization,
        event.data.entries.map(({ entryID }) => entryID),
        "publishing:read"
      )
    );
    const visibleEntries = event.data.entries.filter(({ entryID }) => {
      return accessibleEntryIDs.has(entryID);
    });

    return visibleEntries.length > 0 ? { ...event, data: { entries: visibleEntries } } : null;
  }

  if (event.action === "workspace:delete") {
    const entryIDs = await filterEntryIDs(auth, authorization, event.data.entryIDs, "entry:read");

    return { ...event, data: { ...event.data, entryIDs } };
  }

  return event;
};

export { filterRestrictedWorkspaceEvent, isRestrictedAuthorizationEvent };
