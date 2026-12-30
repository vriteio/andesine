import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as z from "zod";
import {
  entrySelector,
  entryURL,
  PAGE_SIZE,
  runTool,
  toolError,
  type ToolContext
} from "../context";

type Entry = Awaited<ReturnType<ToolContext["client"]["entries"]["get"]>>;
type CommentThread = Awaited<ReturnType<ToolContext["client"]["comments"]["list"]>>["data"][number];

const ENTRY_VIEW_URI = "ui://andesine/entry";
const IMAGE_URL_LIFETIME_SECONDS = 3600;
const MEMBERSHIP_ID_PATTERN = /\bms_\w+/g;
const entryInput = z.string().describe("Entry ID (ent_...) or path (/Collection/Entry)");
const readAnnotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

const loadImageURLs = async (context: ToolContext, entryID: string) => {
  const images = await context.client.assets.listForEntry({
    entryID,
    urlExpiresIn: IMAGE_URL_LIFETIME_SECONDS
  });

  return Object.fromEntries(images.map(({ assetID, url }) => [assetID, url]));
};
const loadCollections = async (context: ToolContext, { collectionID, path }: Entry) => {
  const names = path.split("/").slice(1, -1);

  if (!collectionID || !names.length) return [];

  const { ancestors } = await context.client.collections.get({ collectionID });
  // The API gives only IDs, and the root collection isn't in the path.
  const ids = [...ancestors, collectionID].slice(-names.length);

  return ids.map((id, index) => ({ id, name: names[index] }));
};
/** Without private comments, as the AI app gets all of the view's data. */
const loadSuggestions = async (context: ToolContext, entryID: string) => {
  const threads: CommentThread[] = [];

  let cursor: string | undefined;

  do {
    const page = await context.client.comments.list({
      entryID,
      resolved: false,
      cursor,
      limit: PAGE_SIZE
    });

    threads.push(...page.data);
    cursor = page.pagination.nextCursor ?? undefined;
  } while (cursor);

  return threads
    .filter(({ suggestion, appliedAt, status }) => suggestion && !appliedAt && status === "active")
    .map((thread) => {
      const comments = thread.comments
        .filter((comment) => !comment.private)
        .map((comment) => ({ ...comment, proposal: null }));

      return { ...thread, comments };
    })
    .filter(({ comments }) => comments.length);
};
const loadPeople = async (context: ToolContext, shown: unknown) => {
  const ids = new Set(JSON.stringify(shown).match(MEMBERSHIP_ID_PATTERN));
  const people: Record<string, string> = {};

  let cursor: string | undefined;

  if (!ids.size) return people;

  do {
    const page = await context.client.memberships
      .list({ cursor, limit: PAGE_SIZE })
      .catch(() => null);

    for (const { id, profile } of page?.data ?? []) {
      if (profile.name && ids.has(id)) people[id] = profile.name;
    }

    cursor = page?.pagination.nextCursor ?? undefined;
  } while (cursor && Object.keys(people).length < ids.size);

  return people;
};
const loadView = async (context: ToolContext, target: string) => {
  const entry = await context.client.entries.get({
    ...entrySelector(target),
    contentFormat: "json"
  });
  const url = entryURL(context, entry.id);
  // The view has fallbacks for the parts that can fail.
  const [images, collections, threads, extensions] = await Promise.all([
    loadImageURLs(context, entry.id).catch(() => ({})),
    loadCollections(context, entry).catch(() => null),
    loadSuggestions(context, entry.id),
    context.client.extensions.listViews({}).catch(() => null)
  ]);
  const people = await loadPeople(context, [entry.content, threads]);
  const link = url ? `: ${url}. If your app shows no view, give the person this link.` : "";
  const count = `${threads.length} open suggestion${threads.length === 1 ? "" : "s"}`;

  return {
    text: `Showing ${entry.path} with ${count}${link}`,
    summary: { id: entry.id, path: entry.path, url, openSuggestions: threads.length },
    data: {
      name: entry.name,
      collections,
      content: entry.content,
      images,
      people,
      threads,
      extensions,
      canChange: context.canChange,
      expiresAt: Date.now() + IMAGE_URL_LIFETIME_SECONDS * 1000
    }
  };
};
const registerShowEntry = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "show_entry",
    {
      title: "Show an entry",
      description:
        "Shows an entry to the person in a read-only view, with its open suggestions to apply or reject. Use it only when the person asks to see an entry or to review its suggestions; to read one yourself, use fetch.",
      inputSchema: { entry: entryInput },
      annotations: { ...readAnnotations, title: "Show an entry" },
      _meta: { ui: { resourceUri: ENTRY_VIEW_URI } }
    },
    async ({ entry }) => {
      try {
        const { text, summary, data } = await loadView(context, entry);

        return {
          content: [{ type: "text", text }],
          structuredContent: summary,
          _meta: data
        };
      } catch (error) {
        return toolError(error);
      }
    }
  );
};
/** All data is in the text, as some AI apps pass a view nothing else of its own calls. */
const registerReloadEntryView = (server: McpServer, context: ToolContext) => {
  server.registerTool(
    "reload_entry_view",
    {
      title: "Reload the entry view",
      description:
        "Reloads the view that show_entry opened. Only the view calls it; to read an entry, use fetch.",
      inputSchema: { entry: entryInput },
      annotations: { ...readAnnotations, title: "Reload the entry view" },
      _meta: { ui: { visibility: ["app"] } }
    },
    runTool(async ({ entry }) => {
      const { summary, data } = await loadView(context, entry);

      return { ...summary, ...data };
    })
  );
};
const registerEntryView = (
  server: McpServer,
  { appURL, imageOrigin, extensionOrigin }: ToolContext
) => {
  const mimeType = "text/html;profile=mcp-app";
  const html = `<!doctype html>
<html lang="en" data-accent-color="energy">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="stylesheet" crossorigin href="${appURL}/mcp-view/view.css" />
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="${appURL}/mcp-view/view.js"></script>
  </body>
</html>`;

  server.registerResource("entry-view", ENTRY_VIEW_URI, { mimeType }, (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType,
        text: html,
        _meta: {
          ui: {
            csp: {
              resourceDomains: [appURL, ...(imageOrigin ? [imageOrigin] : [])],
              connectDomains: extensionOrigin ? [extensionOrigin] : []
            }
          }
        }
      }
    ]
  }));
};

const showTools = {
  show_entry: registerShowEntry,
  reload_entry_view: registerReloadEntryView
};

export { registerEntryView, showTools };
