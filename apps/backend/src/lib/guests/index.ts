import { roles, workspaces, type DatabaseClient } from "@andesine/server/database";
import { type GuestPolicy } from "@andesine/contracts/entities";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq } from "drizzle-orm";

const loadGuestRoleID = async (database: DatabaseClient, workspaceID: string): Promise<string> => {
  const [role] = await database
    .select({ id: roles.id })
    .from(roles)
    .where(and(eq(roles.workspaceID, toUUID(workspaceID)), eq(roles.baseRole, "viewer")));

  if (!role) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Viewer role not found" });

  return role.id;
};
const loadGuestPolicy = async (
  database: DatabaseClient,
  workspaceID: string
): Promise<GuestPolicy> => {
  const [policy] = await database
    .select({
      deactivateInactive: workspaces.deactivateInactiveGuests,
      reactivation: workspaces.guestReactivation
    })
    .from(workspaces)
    .where(eq(workspaces.id, toUUID(workspaceID)));

  if (!policy) throw new ORPCError("NOT_FOUND", { message: "Workspace not found" });

  return policy;
};

export { loadGuestPolicy, loadGuestRoleID };
