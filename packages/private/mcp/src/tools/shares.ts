import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { shareAccessType } from "@andesine/contracts/entities";
import * as z from "zod";
import { resolveEntryID, runTool, type ToolContext } from "../context";

type Share = Awaited<ReturnType<ToolContext["client"]["shares"]["invite"]>>;

const entrySchema = z.string().describe("Entry ID (ent_...) or path (/Collection/Entry)");
const emailSchema = z.email().optional();
const shareAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: true
};

const mapShare = (context: ToolContext, share: Share) => ({
  kind: share.kind,
  email: share.email ?? undefined,
  access: share.access,
  expiresAt: share.expiresAt,
  url: `${context.appURL}/share/${share.token ?? share.id}`
});
/** The share of the email address, or else the link. */
const findShare = async (context: ToolContext, entryID: string, email?: string) => {
  const { data } = await context.client.shares.list({ entryID });

  return data.find((share) => {
    return email ? share.email === email.toLowerCase() : share.kind === "link";
  });
};
const registerListShares = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "list_shares",
    {
      title: "List shares",
      description:
        "Lists who an entry is shared with outside the workspace: its public link, and people by email. visitors is how many opened the share. A paused share doesn't work, as the workspace turned off its kind.",
      inputSchema: { entry: entrySchema },
      annotations: {
        title: "List shares",
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false
      }
    },
    runTool(async ({ entry }) => {
      const entryID = await resolveEntryID(context, entry);
      const { data } = await context.client.shares.list({ entryID });

      return {
        shares: data.map((share) => ({
          ...mapShare(context, share),
          paused: share.paused,
          visitors: share.visitors
        }))
      };
    })
  );
};
const registerShareEntry = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "share_entry",
    {
      title: "Share an entry",
      description:
        "Shares the current draft of an entry with people outside the workspace, and returns the link. With email, one person gets an email and signs in with that address. Without it, anyone with the link can open the entry. An existing share keeps its link and gets the new settings. Share only when the person asks for it.",
      inputSchema: {
        entry: entrySchema,
        email: emailSchema.describe("Email address of one person; leave it out for a link"),
        access: shareAccessType,
        expiresAt: z.iso
          .datetime()
          .nullable()
          .optional()
          .describe(
            "End date, or null for never (default: never, or that of the existing share if it hasn't passed)"
          )
      },
      annotations: { ...shareAnnotations, title: "Share an entry" }
    },
    runTool(async ({ entry, email, access, expiresAt }) => {
      const { shares } = context.client;
      const entryID = await resolveEntryID(context, entry);
      const existing = await findShare(context, entryID, email);

      if (existing?.paused && !email) {
        throw new Error(
          "Link sharing is turned off in the workspace. An administrator can turn it on in the sharing settings."
        );
      }

      const isActive = existing?.expiresAt && new Date(existing.expiresAt) > new Date();
      const currentEnd = isActive ? existing.expiresAt : null;
      const input = { access, expiresAt: expiresAt === undefined ? currentEnd : expiresAt };

      if (email) return mapShare(context, await shares.invite({ ...input, entryID, email }));

      // createLink would replace the link.
      return mapShare(
        context,
        await (existing
          ? shares.update({ ...input, id: existing.id })
          : shares.createLink({ ...input, entryID }))
      );
    })
  );
};
const registerRemoveShare = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "remove_share",
    {
      title: "Stop sharing an entry",
      description:
        "Removes a share of an entry: that of one email address, or the link. Its visitors lose access at once, and a new link has another address.",
      inputSchema: {
        entry: entrySchema,
        email: emailSchema.describe("Email address of the person; leave it out for the link")
      },
      annotations: { ...shareAnnotations, title: "Stop sharing an entry" }
    },
    runTool(async ({ entry, email }) => {
      const entryID = await resolveEntryID(context, entry);
      const share = await findShare(context, entryID, email);

      if (!share) throw new Error(`The entry isn't shared ${email ? `with ${email}` : "by link"}`);

      await context.client.shares.deleteMany({ ids: [share.id] });

      return { removed: { kind: share.kind, email }, entry: entryID };
    })
  );
};

const shareTools = {
  list_shares: registerListShares,
  share_entry: registerShareEntry,
  remove_share: registerRemoveShare
};

export { shareTools };
