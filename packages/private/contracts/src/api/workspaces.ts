import { permissionType } from "../entities/roles";
import { workspaceTemplateType, workspaceType } from "../entities/workspaces";
import { id } from "../primitives/id";
import * as z from "zod";
import { baseContract, sessionContract, guestContract } from "./base";

const workspaceSummaryType = workspaceType.pick({
  id: true,
  name: true,
  logo: true
});
const workspaceListItemType = workspaceSummaryType.extend({
  userID: id().describe("ID of the user associated with this workspace membership"),
  currentEntryID: id().optional().describe("ID of the member's latest active entry"),
  exampleCollectionID: id().optional().describe("ID of the collection with the example content"),
  onboardingPending: z
    .boolean()
    .describe("Whether the workspace waits for the welcome page to add its first content"),
  assistant: z
    .object({
      memberID: id().describe("Membership that writes the assistant's comments"),
      configured: z.boolean().describe("Whether the instance has a model for the assistant"),
      enabled: z.boolean().describe("Whether members can ask the assistant")
    })
    .describe("The workspace's assistant, Ande"),
  permissions: z.array(permissionType).describe("Permissions granted to the current member"),
  admin: z.boolean().describe("Whether the current member has the system admin role"),
  guest: z
    .boolean()
    .describe("Whether the current user is a guest, with access to granted collections only"),
  accessPaused: z
    .boolean()
    .describe("Whether the user is a deactivated guest who needs approval to come back"),
  accessRequested: z.boolean().describe("Whether a paused guest has asked for access again"),
  subscriptionPlan: z.string().describe("Effective feature plan identifier"),
  billingEnabled: z.boolean().describe("Whether cloud billing is configured")
});
const workspacesContract = baseContract.router({
  list: baseContract
    .route({
      method: "GET",
      path: "/workspaces",
      summary: "List available workspaces",
      description:
        "Lists workspaces available to the OAuth user, with current role permissions and plan access. Browser sessions can list workspaces across signed-in accounts. Does not require workspace selection and does not count toward API usage.",
      tags: ["workspaces"]
    })
    .meta({
      required: { guest: true, session: true, oauth: true },
      requireWorkspace: false,
      trackUsage: false
    })
    .output(z.array(workspaceListItemType)),
  create: sessionContract
    .meta({
      requireWorkspace: false
    })
    .input(
      z.object({
        name: z.string().min(1).max(50).describe("Name of the workspace")
      })
    )
    .output(workspaceSummaryType),
  update: sessionContract
    .input(
      z.object({
        name: z.string().min(1).max(50).optional().describe("New name of the workspace"),
        assistantEnabled: z.boolean().optional().describe("Whether members can ask the assistant")
      })
    )
    .output(z.void()),
  delete: sessionContract.output(
    z.object({
      workspaceID: id().nullable().describe("The user's fallback workspace after deletion")
    })
  ),
  applyTemplate: sessionContract.input(z.object({ template: workspaceTemplateType })).output(
    z
      .object({
        collectionID: id().describe("ID of the template collection"),
        entryID: id().describe("ID of the first template entry")
      })
      .nullable()
      .describe("The added content, or null when the workspace stays empty")
  ),
  switch: guestContract
    .meta({
      requireWorkspace: false
    })
    .input(
      z.object({
        workspaceID: id().describe("ID of the workspace to switch to")
      })
    )
    .output(z.void())
});

export { workspacesContract, workspaceListItemType };
