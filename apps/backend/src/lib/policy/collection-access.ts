import { collections, type DatabaseClient } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import type { AuthorizedCollectionTree } from "./authorized-collection-tree";
import { hasAuthPermission } from "./permissions";
import type { SessionData } from "./session";

interface CollectionAccessScope {
  restricted: boolean;
  /** Groups and members of a restricted collection. */
  canManageRestricted: boolean;
  canManageGuests: boolean;
  /** Group grants on a standard collection reach only its guests, so guest managers set them. */
  canManageGroups: boolean;
}

const forbidAccessChange = (message: string): never => {
  throw new ORPCError("FORBIDDEN", {
    message,
    data: { hints: ["Ask a workspace administrator to check your role and collection access."] }
  });
};
const loadCollectionAccessScope = async (
  auth: SessionData,
  authorization: AuthorizedCollectionTree,
  database: DatabaseClient,
  collectionID: string
): Promise<CollectionAccessScope> => {
  const [collection] = await database
    .select({ restricted: collections.restricted })
    .from(collections)
    .where(
      and(
        eq(collections.id, toUUID(collectionID)),
        eq(collections.workspaceID, toUUID(auth.workspaceID)),
        isNull(collections.deletedAt)
      )
    );

  const visible = collection && authorization.canAccessCollection(collectionID);

  if (!visible) throw new ORPCError("NOT_FOUND", { message: "Collection not found" });

  const canManageRestricted =
    collection.restricted &&
    authorization.canCollection(collectionID, "collection:manage-restricted-access");
  const canManageGuests = hasAuthPermission(auth, "memberships");

  if (!canManageRestricted && !canManageGuests) {
    forbidAccessChange("You cannot manage access to this collection");
  }

  return {
    restricted: collection.restricted,
    canManageRestricted,
    canManageGuests,
    canManageGroups: collection.restricted ? canManageRestricted : canManageGuests
  };
};

export { forbidAccessChange, loadCollectionAccessScope };
