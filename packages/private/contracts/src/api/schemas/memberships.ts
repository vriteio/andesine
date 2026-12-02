import { inviteType } from "../../entities/invitations";
import { membershipType } from "../../entities/memberships";
import { userProfileType } from "../../entities/users";
import { id } from "../../primitives/id";
import * as z from "zod";

// Guests' requests get no role or kind.
const memberDetailsType = membershipType.partial({ roleID: true, kind: true }).extend({
  roleName: z.string().optional().describe("Name of the member's assigned role"),
  admin: z.boolean().optional().describe("Whether the member is an admin"),
  profile: userProfileType
    .partial({ email: true })
    .describe("Public profile information for the member; no email for guests' requests"),
  lastActiveAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe("When a guest was last active in the workspace"),
  deactivatedAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe("When a guest was deactivated; deactivated guests have no access and no seat"),
  accessRequestedAt: z.iso
    .datetime()
    .nullable()
    .optional()
    .describe("When a deactivated guest asked for access again")
});
const collectionGrantType = z.object({
  collectionID: id().describe("ID of the collection"),
  roleID: id().describe("ID of the role; only its content and comments permissions apply")
});
const inviteDetailsType = inviteType.extend({
  collections: z
    .array(collectionGrantType)
    .describe("Collections a guest gets on accepting; empty for members"),
  inviteLink: z
    .url()
    .optional()
    .describe("Signed URL for accepting the invitation; only for admins and the invite's creator"),
  workspaceID: id().describe("ID of the workspace the invite belongs to")
});
const membershipInviteResultType = z.object({
  inviteID: inviteType.shape.id,
  inviteLink: z.string().url().describe("Invite link that can be shared manually"),
  emailDelivery: z
    .enum(["sent", "manual", "failed"])
    .describe("Whether the invite email was sent, must be shared manually, or failed")
});
const inviteDeliveryResultType = z.object({
  emailDelivery: z
    .enum(["sent", "manual", "failed"])
    .describe("Whether the invitation email was sent, must be shared manually, or failed")
});
const acceptedInviteType = z.object({
  workspaceID: id().describe("ID of the workspace that was joined"),
  workspaceName: z.string().describe("Name of the workspace that was joined")
});
type MemberDetails = z.infer<typeof memberDetailsType>;

export {
  collectionGrantType,
  memberDetailsType,
  inviteDetailsType,
  membershipInviteResultType,
  inviteDeliveryResultType,
  acceptedInviteType
};

export type { MemberDetails };
