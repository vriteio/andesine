import { collections, entries } from "@andesine/server/database";
import {
  subscribeToCollectionEvents,
  subscribeToEntryEvents,
  subscribeToGroupEvents,
  subscribeToMembershipEvents,
  subscribeToRoleEvents,
  subscribeToSchemaMigrationEvents,
  subscribeToSchemaEvents,
  subscribeToWorkspaceStateEvents
} from "#backend/events";
import { db } from "#backend/lib/adapters";
import {
  hasAuthPermission,
  isGuestAuthorization,
  isSessionAuthorizationEvent
} from "#backend/lib/policy";
import { toUUID } from "@andesine/contracts/primitives";
import { type Hocuspocus, type WebSocketLike } from "@hocuspocus/server";
import { eq } from "drizzle-orm";
import {
  prepareSchemaMigrationDocuments,
  resetSchemaContentDocument,
  resetSchemaContentDocuments
} from "./schema-content";
import type { CollaborationContext } from "./types";

const registerCollaborationEvents = (collab: Hocuspocus<CollaborationContext>): void => {
  /** Guests' trees also change with plain moves, e.g. out of their collections. */
  const resetRestrictedConnections = (workspaceID: string, guestsOnly = false) => {
    const affectedSockets = new Set<WebSocketLike>();

    for (const document of collab.documents.values()) {
      for (const connection of document.getConnections()) {
        const auth = connection.context.auth;

        if (auth?.workspaceID !== workspaceID) continue;

        const affected = guestsOnly
          ? isGuestAuthorization(auth)
          : !hasAuthPermission(auth, "read:restricted_collections");

        if (affected) affectedSockets.add(connection.webSocket);
      }
    }

    for (const socket of affectedSockets) {
      socket.close(4205, "Reset Connection");
    }
  };
  const resetAffectedConnections = (event: Parameters<typeof isSessionAuthorizationEvent>[1]) => {
    const affectedSockets = new Set<WebSocketLike>();

    for (const document of collab.documents.values()) {
      for (const connection of document.getConnections()) {
        const auth = connection.context.auth;

        if (auth && isSessionAuthorizationEvent(auth, event)) {
          affectedSockets.add(connection.webSocket);
        }
      }
    }

    for (const socket of affectedSockets) {
      socket.close(4205, "Reset Connection");
    }
  };
  const resetUserConnections = (workspaceID: string, userIDs: string[]) => {
    const affectedUserIDs = new Set(userIDs);
    const affectedSockets = new Set<WebSocketLike>();

    for (const document of collab.documents.values()) {
      for (const connection of document.getConnections()) {
        const auth = connection.context.auth;
        const userID = auth?.session?.userID;

        if (auth?.workspaceID === workspaceID && userID && affectedUserIDs.has(userID)) {
          affectedSockets.add(connection.webSocket);
        }
      }
    }

    for (const socket of affectedSockets) {
      socket.close(4205, "Reset Connection");
    }
  };

  subscribeToMembershipEvents("*", resetAffectedConnections);
  subscribeToRoleEvents("*", (event, channel) => {
    const workspaceID = channel.split(":")[0];

    if (event.action !== "role:create" && event.affectedUserIDs) {
      resetUserConnections(workspaceID, event.affectedUserIDs);
      return;
    }

    resetAffectedConnections(event);
  });
  subscribeToGroupEvents("*", (event, channel) => {
    const workspaceID = channel.split(":")[0];

    if ("affectedUserIDs" in event && event.affectedUserIDs) {
      resetUserConnections(workspaceID, event.affectedUserIDs);
    }
  });

  subscribeToCollectionEvents("*", (event) => {
    const changesAccess =
      event.action === "collection:restore" ||
      (event.action === "collection:move" && event.data.restrictedBoundaryChanged === true) ||
      (event.action === "collection:update" && event.data.restricted !== undefined);
    const changesGuestAccess = event.action === "collection:move" && event.data.parentChanged;

    if (!changesAccess && !changesGuestAccess) return;

    void (async () => {
      const collectionID =
        event.action === "collection:restore" ? event.data.collection.id : event.data.id;
      const [collection] = await db
        .select({ workspaceID: collections.workspaceID })
        .from(collections)
        .where(eq(collections.id, toUUID(collectionID)));

      if (!collection) return;

      resetRestrictedConnections(collection.workspaceID, !changesAccess);
    })();
  });

  subscribeToEntryEvents("*", (event) => {
    if (event.action === "entry:content-reset") {
      void resetSchemaContentDocument(collab, event.data.id);
      return;
    }

    // Reorders don't change access.
    if (event.action === "entry:move" && event.data.collectionID !== undefined) {
      const changesAccess = event.data.restrictedBoundaryChanged === true;

      void (async () => {
        const [entry] = await db
          .select({ workspaceID: entries.workspaceID })
          .from(entries)
          .where(eq(entries.id, toUUID(event.data.id)));

        if (!entry) return;

        resetRestrictedConnections(entry.workspaceID, !changesAccess);
      })();
      return;
    }

    if (event.action !== "entry:delete") return;

    for (const entryID of event.data.ids) {
      collab.closeConnections(entryID);
    }
  });

  subscribeToSchemaEvents("*", (event) => {
    if (event.action === "schema:content-reset") {
      void resetSchemaContentDocument(collab, event.data.id);
    } else if (event.action === "schema:delete") {
      collab.closeConnections(event.data.id);
    }
  });

  subscribeToSchemaMigrationEvents("*", (event) => {
    // Other instances prepare their open documents here; the starting one shares its own run.
    if (event.data.status === "queued") {
      prepareSchemaMigrationDocuments(collab, [...new Set(event.data.collectionIDs)]).catch(
        (error: unknown) => {
          console.error("Failed to prepare documents for a schema migration", { error });
        }
      );
      return;
    }

    // Activation and rollback can both replace stored content. Reload every affected
    // document, including those kept open by users with read-only access.
    if (event.data.status !== "completed" && event.data.status !== "failed") return;

    void resetSchemaContentDocuments(collab, [...new Set(event.data.collectionIDs)]);
  });

  subscribeToWorkspaceStateEvents("*", (event) => {
    if (event.action !== "workspace:delete") {
      resetAffectedConnections(event);
      return;
    }

    for (const entryID of event.data.entryIDs) {
      collab.closeConnections(entryID);
    }
  });
};

export { registerCollaborationEvents };
