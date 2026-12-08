import { id } from "../primitives/id";
import * as z from "zod";
import type { Permission } from "./roles";

/** Guests' operation checks; their collection tree limits where these apply. */
const GUEST_PERMISSIONS: Permission[] = ["content", "comments"];
const membershipKindType = z.enum(["member", "guest"]);
const guestReactivationType = z.enum(["automatic", "approval"]);
const membershipType = z.object({
  id: id().describe("ID of the membership"),
  userID: id().describe("ID of the user"),
  roleID: id().describe("ID of the role; ignored for guests"),
  kind: membershipKindType.describe(
    "Member (a seat with a workspace role) or guest (access to granted collections only)"
  )
});
const guestPolicyType = z.object({
  deactivateInactive: z
    .boolean()
    .describe("Whether guests without activity for 30 days are deactivated"),
  reactivation: guestReactivationType.describe(
    "Whether deactivated guests reactivate on their next visit, or require approval"
  )
});
type Membership = z.infer<typeof membershipType>;
type MembershipKind = z.infer<typeof membershipKindType>;
type GuestPolicy = z.infer<typeof guestPolicyType>;
export {
  GUEST_PERMISSIONS,
  guestPolicyType,
  guestReactivationType,
  membershipKindType,
  membershipType
};
export type { GuestPolicy, Membership, MembershipKind };
