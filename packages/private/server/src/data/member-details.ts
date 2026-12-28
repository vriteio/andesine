import { memberships, roles, users, type DatabaseClient } from "@andesine/server/database";
import { toMembershipID, toRoleID, toUUID, toUserID } from "@andesine/contracts/primitives";
import { type Membership } from "@andesine/contracts/entities";
import { type MemberDetails } from "@andesine/contracts/memberships";
import { and, eq, sql } from "drizzle-orm";

interface MemberDetailsRow {
  id: string;
  userID: string;
  roleID: string;
  kind: Membership["kind"];
  lastActiveAt: Date | null;
  deactivatedAt: Date | null;
  accessRequestedAt: Date | null;
  roleName: string;
  baseRole: string | null;
  userName: string;
  userEmail: string;
  userImage: string | null;
}

const memberDetailsColumns = {
  id: memberships.id,
  userID: memberships.userID,
  roleID: memberships.roleID,
  // The assistant isn't listed or managed.
  kind: sql<Membership["kind"]>`${memberships.kind}`,
  lastActiveAt: memberships.lastActiveAt,
  deactivatedAt: memberships.deactivatedAt,
  accessRequestedAt: memberships.accessRequestedAt,
  roleName: roles.name,
  baseRole: roles.baseRole,
  userName: users.name,
  userEmail: users.email,
  userImage: users.image
};

/** Guests see names and avatars only. */
const toMemberDetails = (row: MemberDetailsRow, guestView?: boolean): MemberDetails => {
  const guest = row.kind === "guest";
  const profile = {
    id: toUserID(row.userID),
    name: row.userName,
    ...(row.userImage && { image: row.userImage })
  };

  if (guestView) return { id: toMembershipID(row.id), userID: profile.id, profile };

  return {
    id: toMembershipID(row.id),
    userID: profile.id,
    roleID: toRoleID(row.roleID),
    kind: row.kind,
    ...(!guest && { roleName: row.roleName }),
    admin: !guest && row.baseRole === "admin",
    profile: { ...profile, email: row.userEmail },
    ...(guest && {
      lastActiveAt: row.lastActiveAt?.toISOString() ?? null,
      deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
      accessRequestedAt: row.accessRequestedAt?.toISOString() ?? null
    })
  };
};
/** The member view of one membership, as membership events carry it. */
const loadMemberDetails = async (
  database: DatabaseClient,
  input: { workspaceID: string; membershipID: string }
): Promise<MemberDetails | undefined> => {
  const [row] = await database
    .select(memberDetailsColumns)
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userID))
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .where(
      and(
        eq(memberships.workspaceID, toUUID(input.workspaceID)),
        eq(memberships.id, toUUID(input.membershipID))
      )
    );

  return row && toMemberDetails(row);
};

export { loadMemberDetails, memberDetailsColumns, toMemberDetails };
