import { pageInputType, paginationType } from "./schemas/pagination";
import { membershipInviteErrors } from "./errors";
import { id } from "../primitives/id";
import { MAX_COLLECTION_GRANTS } from "../limits";
import * as z from "zod";
import { authenticatedContract, baseContract, sessionContract } from "./base";
import { guestPolicyType, membershipKindType } from "../entities/memberships";
import {
  acceptedInviteType,
  collectionGrantType,
  inviteDeliveryResultType,
  inviteDetailsType,
  memberDetailsType,
  membershipInviteResultType
} from "./schemas/memberships";

const membershipsContract = baseContract.prefix("/memberships").router({
  list: authenticatedContract
    .route({
      summary: "List workspace members",
      description:
        "Lists workspace memberships with role and user details. Use pagination.nextCursor to continue with the same filters; concurrent changes can affect later pages.",
      tags: ["memberships"],
      method: "GET",
      path: "/"
    })
    .meta({ example: {} })
    .meta({ required: { guest: true, session: true, key: ["read:memberships"] } })
    .input(pageInputType)
    .output(z.object({ data: z.array(memberDetailsType), pagination: paginationType })),
  update: authenticatedContract
    .route({
      summary: "Update a membership",
      description:
        "Assigns a new role to a member, switches a membership between member and guest, or deactivates or reactivates a guest. Switching to member needs roleID and removes the guest's collection grants; switching to guest keeps only collection grants. A guest deactivated here stays deactivated until reactivated here. Requires the Pro plan and permission to delegate the roles. Administrator assignments have additional restrictions.",
      tags: ["memberships"],
      method: "PATCH",
      path: "/{id}"
    })
    .meta({ example: { id: "ms_example", roleID: "rl_example" } })
    .meta({ required: { session: true, key: ["memberships"] } })
    .input(
      z.object({
        id: id().describe("ID of the membership to update"),
        roleID: id().optional().describe("New role ID; members only"),
        kind: membershipKindType.optional().describe("Switch between member and guest"),
        active: z.boolean().optional().describe("Deactivate (false) or reactivate (true) a guest")
      })
    )
    .output(z.void()),
  listAccess: authenticatedContract
    .route({
      summary: "List a membership's collections",
      description:
        "Lists the collections granted directly to a guest or member, with their roles; for members, restricted collections only. Group grants and collections you can't access are not included.",
      tags: ["memberships"],
      method: "GET",
      path: "/{id}/access"
    })
    .meta({ example: { id: "ms_example" } })
    .meta({ required: { session: true, key: ["memberships"] } })
    .input(z.object({ id: id().describe("ID of the membership") }))
    .output(z.object({ collections: z.array(collectionGrantType) })),
  setAccess: authenticatedContract
    .route({
      summary: "Set a membership's collections",
      description:
        "Replaces the collections granted directly to a guest or member. Guests get access to these collections only, and only the content and comments permissions of each role apply. Guests can't be granted collections inside a restricted collection, only the restricted collection itself. Members can be granted restricted collections only. Grants on collections you can't access stay. Requires permission to delegate the roles.",
      tags: ["memberships"],
      method: "PUT",
      path: "/{id}/access"
    })
    .meta({
      example: {
        id: "ms_example",
        collections: [{ collectionID: "col_example", roleID: "rl_example" }]
      }
    })
    .meta({ required: { session: true, key: ["memberships"] } })
    .input(
      z.object({
        id: id().describe("ID of the guest or member"),
        collections: z.array(collectionGrantType).max(MAX_COLLECTION_GRANTS)
      })
    )
    .output(z.void()),
  remove: authenticatedContract
    .route({
      summary: "Remove a workspace member",
      description:
        "Removes the membership and its workspace access. Administrator memberships have additional restrictions.",
      tags: ["memberships"],
      method: "DELETE",
      path: "/{id}"
    })
    .meta({ example: { id: "ms_example" } })
    .meta({ required: { session: true, key: ["memberships"] } })
    .input(
      z.object({
        id: id().describe("ID of the membership to remove")
      })
    )
    .output(z.void()),
  invite: authenticatedContract
    .errors(membershipInviteErrors)
    .route({
      summary: "Invite a workspace member",
      description:
        "Creates an invitation and attempts email delivery. Check emailDelivery in the result. With link instead of email, creates a single-use link that anyone can accept, with emailDelivery manual. Requires the Pro plan and permission to delegate the selected role. Existing membership or pending invitation returns a conflict.",
      tags: ["memberships"],
      method: "POST",
      path: "/"
    })
    .meta({ example: { email: "editor@example.com", roleID: "rl_example" } })
    // Checked before the handler, so the invitation limit counts only allowed requests.
    .meta({ required: { session: ["memberships"], key: ["memberships"] } })
    .input(
      z
        .object({
          email: z.email().optional().describe("Email address of the user to invite"),
          link: z
            .literal(true)
            .optional()
            .describe("Create a single-use link that anyone can accept, instead of an email"),
          roleID: id().optional().describe("ID of the role to assign; required for members"),
          kind: membershipKindType.optional().describe("Invite a member (default) or a guest"),
          collections: z
            .array(collectionGrantType)
            .max(MAX_COLLECTION_GRANTS)
            .optional()
            .describe(
              "Collections the person gets on accepting, each with a role: required for guests; restricted collections only for members. Inside a restricted collection, only the restricted collection itself can be granted."
            )
        })
        // Explicit, so a missing email never creates an open link.
        .refine((input) => Boolean(input.email) !== Boolean(input.link), {
          message: "Use exactly one of email or link",
          path: ["email"]
        })
        .refine(
          (input) => {
            return input.kind === "guest"
              ? Boolean(input.collections?.length)
              : Boolean(input.roleID);
          },
          { message: "Members need roleID; guests need collections", path: ["kind"] }
        )
    )
    .output(membershipInviteResultType),
  listInvites: authenticatedContract
    .route({
      summary: "List invitations",
      description:
        "Lists pending, unexpired workspace invitations. Use pagination.nextCursor to continue. Requires the Pro plan.",
      tags: ["memberships"],
      method: "GET",
      path: "/invites"
    })
    .meta({ example: {} })
    .meta({ required: { session: true, key: ["memberships"] } })
    .input(pageInputType)
    .output(z.object({ data: z.array(inviteDetailsType), pagination: paginationType })),
  resendInvite: authenticatedContract
    .route({
      summary: "Resend an invitation",
      description:
        "Attempts email delivery again for a pending invitation. Check emailDelivery in the result. Requires the Pro plan.",
      tags: ["memberships"],
      method: "POST",
      path: "/invites/{id}/resend"
    })
    .meta({ example: { id: "inv_example" } })
    .meta({ required: { session: ["memberships"], key: ["memberships"] } })
    .input(
      z.object({
        id: id().describe("ID of the pending invitation")
      })
    )
    .output(inviteDeliveryResultType),
  revokeInvite: authenticatedContract
    .route({
      summary: "Revoke an invitation",
      description:
        "Revokes a pending invitation so it can no longer be accepted. Requires the Pro plan.",
      tags: ["memberships"],
      method: "DELETE",
      path: "/invites/{id}"
    })
    .meta({ example: { id: "inv_example" } })
    .meta({ required: { session: true, key: ["memberships"] } })
    .input(
      z.object({
        id: id().describe("ID of the invite to revoke")
      })
    )
    .output(z.void()),
  requestAccess: sessionContract
    .route({ method: "POST", path: "/request-access" })
    .meta({ requireWorkspace: false })
    .input(z.object({ workspaceID: id().describe("ID of the workspace with the paused access") }))
    .output(z.void()),
  getGuestPolicy: sessionContract
    .route({ method: "GET", path: "/guest-policy" })
    .output(guestPolicyType),
  updateGuestPolicy: sessionContract
    .route({ method: "PATCH", path: "/guest-policy" })
    .input(guestPolicyType.partial())
    .output(guestPolicyType),
  acceptInvite: sessionContract
    .route({
      method: "POST",
      path: "/accept"
    })
    .meta({ requireWorkspace: false })
    .input(
      z.object({
        id: id().describe("ID of the invitation"),
        expires: z.number().int().positive().describe("Signed URL expiration time"),
        signature: z.string().length(64).describe("HMAC signature for the invitation URL")
      })
    )
    .output(acceptedInviteType)
});

export { membershipsContract };
