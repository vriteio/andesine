import { isPersonMembership, memberships, roles, users } from "@andesine/server/database";
import { DEFAULT_PAGE_SIZE } from "@andesine/contracts/limits";
import { toPage, type Page, type PageInput } from "#backend/lib/api/pagination";
import { toUUID } from "@andesine/contracts/primitives";
import { db } from "#backend/lib/adapters";
import { type MemberDetails } from "@andesine/contracts/memberships";
import { memberDetailsColumns, toMemberDetails } from "@andesine/server/data";
import { isGuestAuthorization, withAuthorization } from "#backend/lib/policy";
import { and, asc, eq, gt } from "drizzle-orm";

const listMembersOperation = async (
  input: PageInput & {
    workspaceID: string;
    /** Guests see names and avatars only. */
    guestView?: boolean;
  }
): Promise<Page<MemberDetails>> => {
  const limit = input.limit ?? DEFAULT_PAGE_SIZE;
  const rows = await db
    .select(memberDetailsColumns)
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userID))
    .innerJoin(roles, eq(roles.id, memberships.roleID))
    .where(
      and(
        eq(memberships.workspaceID, toUUID(input.workspaceID)),
        isPersonMembership,
        input.cursor ? gt(memberships.id, toUUID(input.cursor)) : undefined
      )
    )
    .orderBy(asc(memberships.id))
    .limit(limit + 1);

  return toPage(
    rows.map((row) => toMemberDetails(row, input.guestView)),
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
