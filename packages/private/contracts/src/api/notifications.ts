import { notificationEmailType, notificationType } from "../entities/notifications";
import { type AuthorizationRequirements } from "../permissions/requirements";
import { id } from "../primitives/id";
import * as z from "zod";
import { authenticatedContract, baseContract, guestContract } from "./base";
import { pageInputType, paginationType } from "./schemas/pagination";

// Key permissions let MCP tokens in; services reject API keys, which aren't a person.
const userRequirements: AuthorizationRequirements = {
  guest: true,
  session: true,
  oauth: true,
  key: ["read:entries"]
};
const notificationsContract = baseContract.router({
  list: authenticatedContract
    .route({
      summary: "List notifications",
      description:
        "Lists your notifications in the workspace, newest first: mentions, replies in your threads, your resolved threads and suggestions, and people properties you were added to. Signed-in users only; API keys can't call it.",
      tags: ["notifications"],
      method: "GET",
      path: "/notifications"
    })
    .meta({ required: userRequirements })
    .input(
      pageInputType.extend({
        unread: z
          .boolean()
          .optional()
          .describe("True for unread only, false for read only; both by default")
      })
    )
    .output(
      z.object({
        data: z.array(notificationType),
        pagination: paginationType,
        unreadCount: z.number().int().describe("Number of unread notifications")
      })
    ),
  markRead: authenticatedContract
    .route({
      summary: "Mark notifications as read or unread",
      description:
        "Marks your notifications as read, or as unread with `read: false`: the given ones, those of a comment thread, or all when neither is set.",
      tags: ["notifications"],
      method: "POST",
      path: "/notifications/read"
    })
    .meta({ required: userRequirements })
    .input(
      z.object({
        ids: z.array(id()).max(100).optional().describe("IDs of the notifications"),
        threadID: id().optional().describe("ID of a comment thread"),
        read: z.boolean().optional().describe("False to mark as unread; true by default")
      })
    )
    .output(z.void()),
  getSettings: guestContract
    .route({ method: "GET", path: "/notifications/settings" })
    .output(z.object({ email: notificationEmailType })),
  updateSettings: guestContract
    .route({ method: "PUT", path: "/notifications/settings" })
    .input(z.object({ email: notificationEmailType }))
    .output(z.object({ email: notificationEmailType })),
  listPeople: guestContract
    .route({ method: "GET", path: "/entries/{entryID}/people" })
    .input(z.object({ entryID: id() }))
    .output(
      z.object({
        data: z.array(
          z.object({
            id: id(),
            name: z.string(),
            image: z.string().nullable(),
            guest: z.boolean()
          })
        )
      })
    ),
  listMutedThreads: guestContract
    .route({ method: "GET", path: "/entries/{entryID}/muted-threads" })
    .input(z.object({ entryID: id() }))
    .output(z.object({ threadIDs: z.array(id()) })),
  muteThread: guestContract
    .route({ method: "PUT", path: "/comment-threads/{threadID}/muted" })
    .input(z.object({ threadID: id(), muted: z.boolean() }))
    .output(z.void()),
  // One-click unsubscribe (RFC 8058): mail clients POST to the URL, so the token is in the query.
  unsubscribe: baseContract
    .route({ method: "POST", path: "/notifications/unsubscribe", inputStructure: "detailed" })
    .input(z.object({ query: z.object({ token: z.string().max(200) }) }))
    .output(z.void())
});

export { notificationsContract };
