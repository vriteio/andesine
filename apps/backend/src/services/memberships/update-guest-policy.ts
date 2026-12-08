import { workspaces } from "@andesine/server/database";
import { type GuestPolicy } from "@andesine/contracts/entities";
import { withAuthorization } from "#backend/lib/policy";
import { loadGuestPolicy } from "#backend/lib/guests";
import { eq } from "drizzle-orm";

const updateGuestPolicy = withAuthorization<Partial<GuestPolicy>, undefined, GuestPolicy>(
  { permissions: { session: ["memberships"] }, plan: "pro" },
  async ({ database, input, workspaceID }) => {
    const isEmpty = Object.values(input).every((value) => value === undefined);

    if (!isEmpty) {
      await database
        .update(workspaces)
        .set({
          deactivateInactiveGuests: input.deactivateInactive,
          guestReactivation: input.reactivation
        })
        .where(eq(workspaces.id, workspaceID));
    }

    return loadGuestPolicy(database, workspaceID);
  }
);

export { updateGuestPolicy };
