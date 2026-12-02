import { memberships, roles, users } from "@andesine/server/database";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";
import { toPage, type Page, type PageInput } from "#backend/lib/api/pagination";
import { toMembershipID, toRoleID, toUUID, toUserID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { type Membership, type UserProfile } from "@andesine/contracts/entities";
import { isGuestAuthorization, withAuthorization } from "#backend/lib/policy";
import { and, asc, eq, gt } from "drizzle-orm";

interface MemberDetails extends Omit<Membership, "roleID" | "kind"> {
  roleID?: string;
  kind?: Membership["kind"];
  roleName?: string;
  admin?: boolean;
  profile: Omit<UserProfile, "email"> & { email?: string };
  lastActiveAt?: string | null;
  deactivatedAt?: string | null;
  accessRequestedAt?: string | null;
}

const listMembersOperation = async (
  input: PageInput & {
    workspaceID: string;
    /** Guests see names and avatars only. */
    guestView?: boolean;
  }
): Promise<Page<MemberDetails>> => {
  const limit = input.limit ?? DEFAULT_PAGE_SIZE;
  const rows = await db
    .select({
      id: memberships.id,
      userID: memberships.userID,
      roleID: memberships.roleID,
      kind: memberships.kind,
      lastActiveAt: memberships.lastActiveAt,
      deactivatedAt: memberships.deactivatedAt,
      accessRequestedAt: memberships.accessRequestedAt,
      roleName: roles.name,
      baseRole: roles.baseRole,
      userName: users.name,
      userEmail: users.email,
      userImage: users.image
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userID))
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .where(
      and(
        eq(memberships.workspaceID, toUUID(input.workspaceID)),
        input.cursor ? gt(memberships.id, toUUID(input.cursor)) : undefined
      )
    )
    .orderBy(asc(memberships.id))
    .limit(limit + 1);

  return toPage(
    rows.map((row) => {
      const guest = row.kind === "guest";
      const profile = {
        id: toUserID(row.userID),
        name: row.userName,
        ...(row.userImage && { image: row.userImage })
      };

      if (input.guestView) {
        return { id: toMembershipID(row.id), userID: profile.id, profile };
      }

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
    }),
    limit
  );
};
const listMembers = withAuthorization<PageInput, undefined, Page<MemberDetails>>(
  { permissions: { session: true, key: ["read:memberships"] } },
  async ({ auth, workspaceID, input }) => {
    return listMembersOperation({ workspaceID, ...input, guestView: isGuestAuthorization(auth) });
  }
);

export { listMembers };
export type { MemberDetails };
