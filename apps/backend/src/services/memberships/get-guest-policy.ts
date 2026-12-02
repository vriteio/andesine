import { type GuestPolicy } from "@andesine/contracts/entities";
import { withAuthorization } from "#backend/lib/policy";
import { loadGuestPolicy } from "#backend/lib/guests";

const getGuestPolicy = withAuthorization<object, undefined, GuestPolicy>(
  { permissions: { session: ["memberships"] } },
  ({ database, workspaceID }) => loadGuestPolicy(database, workspaceID)
);

export { getGuestPolicy };
