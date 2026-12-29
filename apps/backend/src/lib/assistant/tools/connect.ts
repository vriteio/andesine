import {
  createMCPServer,
  type CreateMCPServerOptions,
  createMemoryCheckpointStore,
  formatElementsGuide
} from "@andesine/mcp";
import { type AssistantChange } from "@andesine/contracts/entities";
import { toUUID } from "@andesine/contracts/primitives";
import { type CommentProposalChange } from "@andesine/server/database";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { dynamicTool, jsonSchema, type ToolSet } from "ai";
import { db } from "#backend/lib/adapters";
import { getEntryBuiltIn, loadHiddenScope } from "#backend/lib/content";
import { DOCS_URL } from "#backend/lib/onboarding";
import { type AssistantAuthorization } from "#backend/lib/policy";
import { PRIVATE_RULES } from "../prompts/comment";
import { CONFIRMED_TOOLS, createProposalRecorder } from "../proposals/recorder";
import { PAGE_TOOL } from "./web-page";

interface AssistantToolsInput extends Pick<CreateMCPServerOptions, "client" | "identity"> {
  workspaceID: string;
  threadID?: string;
  canReadMore: boolean;
  extraTools?: ToolSet;
  getAccess(): AssistantAuthorization;
  readMore(): Promise<void>;
  onWrite?(): void;
  refreshAccess(): Promise<void>;
}
interface AssistantTools {
  tools: ToolSet;
  guide: string;
  changes: AssistantChange[];
  proposed: CommentProposalChange[];
  getActiveTools(): string[];
  describeStep(name: string, input: unknown): string;
  close(): Promise<void>;
}

const READ_PRIVATELY_TOOL = "read_privately";
const STEP_LABELS: Record<string, string> = {
  [READ_PRIVATELY_TOOL]: "Reading restricted content",
  [PAGE_TOOL]: "Reading a web page",
  use_app: "Using the app",
  get_tree: "Looking through the workspace",
  search_images: "Searching images",
  list_comments: "Reading comments",
  list_versions: "Looking at versions",
  list_shares: "Looking at shares",
  get_publish_status: "Looking for unpublished changes",
  get_settings_page: "Looking for the settings",
  add_comment: "Commenting",
  update_comment: "Commenting",
  resolve_comment: "Resolving comments"
};
const TARGET_STEP_LABELS: Record<string, string> = {
  search: "Searching",
  fetch: "Reading",
  create_collection: "Creating",
  create_entry: "Creating",
  edit_entry: "Editing",
  write_entry: "Writing",
  suggest_edit: "Suggesting edits",
  move: "Moving"
};
const COMMENT_TOOLS = ["add_comment", "suggest_edit", "update_comment"];
// Their results can include content that a thread's readers can't see.
const MEMBER_TOOLS = [
  "list_channels",
  "list_members",
  "list_notifications",
  "mark_notifications_read",
  "get_publish_status",
  "list_shares"
];
const CHANGE_TOOLS = ["create_collection", "create_entry", "edit_entry", "write_entry", "move"];

const getResultText = ({ content }: CallToolResult): string => {
  return content.flatMap((item) => (item.type === "text" ? [item.text] : [])).join("\n");
};
const describeStep = (tool: string, input: unknown): string => {
  const { id, entry, targets, path, name, collection, query, url } = (input ?? {}) as Record<
    string,
    unknown
  >;
  const [target, ...others] = Array.isArray(targets) ? targets : [];
  const item = [id, entry, target, path, name].find((value) => typeof value === "string") as
    string | undefined;
  const label = TARGET_STEP_LABELS[tool];

  if (typeof url === "string" && url.includes(DOCS_URL)) return "Reading the Andesine docs";
  if (!label) return STEP_LABELS[tool] ?? "Working";
  if (tool === "search") {
    const isHidden = typeof collection === "string" && collection.startsWith("/.");

    if (isHidden) return "Working";

    return query ? `${label}: ${query}` : label;
  }

  if (!item || item.startsWith("/.")) return "Working";
  if (others.length) return `${label}: ${others.length + 1} items`;

  return `${label}: ${item.split("/").filter(Boolean).pop() ?? "content"}`;
};
const connectMCPClient = async (options: CreateMCPServerOptions): Promise<Client> => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "Ande", version: "0.0.0" });
  const server = await createMCPServer(options);

  await server.connect(serverTransport);
  await client.connect(clientTransport);

  return client;
};
const connectAssistantTools = async ({
  threadID,
  canReadMore,
  extraTools = {},
  getAccess,
  readMore,
  refreshAccess,
  onWrite,
  ...options
}: AssistantToolsInput): Promise<AssistantTools> => {
  const changes: AssistantChange[] = [];
  const versionIDs = new Map<string, string>();
  const recorder = createProposalRecorder(options.client);

  let writes: Promise<unknown> = Promise.resolve();
  let hasMoved = false;

  const isHeld = async (tool: string, input: Record<string, unknown>): Promise<boolean> => {
    const isNew = changes.some((change) => {
      return change.tool === "create_collection" && change.id === input.collection;
    });

    if (tool === "set_schema" && isNew && !hasMoved) return false;

    return CONFIRMED_TOOLS.some((name) => name === tool) || input.confirmedDataLoss === true;
  };
  const client = await connectMCPClient({
    ...options,
    hold: { isHeld, add: recorder.add },
    checkpoints: {
      ...createMemoryCheckpointStore(),
      saved: (entryID, versionID) => versionIDs.set(entryID, versionID)
    }
  });
  const [{ tools }, elements] = await Promise.all([
    client.listTools(),
    options.client.extensions.listElements({}).catch(() => [])
  ]);
  const readTools = tools
    .filter(({ annotations }) => annotations?.readOnlyHint)
    .map(({ name }) => name);
  const getActiveTools = (): string[] => {
    const access = getAccess();
    const canUseAll = !access.readableCollectionIDs && !access.entryOnly;
    const extra = [
      ...Object.keys(extraTools),
      ...(canReadMore && !canUseAll ? [READ_PRIVATELY_TOOL] : [])
    ];

    // Other readers could see these writes, so a person confirms them.
    if (access.private) return [...readTools, ...CONFIRMED_TOOLS, ...extra];
    if (access.entryOnly) return [...COMMENT_TOOLS, ...CONFIRMED_TOOLS, ...extra];

    return [
      ...tools.map(({ name }) => name).filter((name) => canUseAll || !MEMBER_TOOLS.includes(name)),
      ...extra
    ];
  };
  const isAgentNote = async (id: string): Promise<boolean> => {
    const workspaceID = toUUID(options.workspaceID);

    if (id.startsWith("ent_")) {
      return (await getEntryBuiltIn(db, workspaceID, toUUID(id))) === ".Agent";
    }

    return (await loadHiddenScope(db, workspaceID)).getHiddenCollection(toUUID(id)) === ".Agent";
  };
  const recordChange = async (tool: string, { structuredContent = {} }: CallToolResult) => {
    if (!CHANGE_TOOLS.includes(tool)) return;

    const items = (structuredContent.moved ?? [structuredContent]) as Array<{ id?: unknown }>;

    for (const { id } of items) {
      const isRecorded = changes.some((change) => change.id === id);

      if (typeof id !== "string" || isRecorded || (await isAgentNote(id))) continue;

      changes.push({ tool, id, versionID: versionIDs.get(id) ?? null });
    }
  };
  const callTool = async (
    name: string,
    input: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<string> => {
    // A stopped run makes no more changes.
    signal?.throwIfAborted();

    // Access can change during the model's parallel calls.
    if (!getActiveTools().includes(name)) return "This tool isn't available in this run.";

    // Models do this despite the instructions.
    if (threadID && name === "add_comment" && input.thread === threadID) {
      return "Not posted. Your final message is the reply in this thread.";
    }

    if (name === "move") hasMoved = true;

    const result = (await client.callTool({ name, arguments: input }, undefined, {
      signal
    })) as CallToolResult;

    if (!result.isError) await recordChange(name, result);
    // An entry's path can create collections too.
    if (name.startsWith("create_")) await refreshAccess();

    return getResultText(result);
  };
  const mcpTools = tools.map(({ name, description, inputSchema }) => [
    name,
    dynamicTool({
      description,
      inputSchema: jsonSchema(inputSchema as Parameters<typeof jsonSchema>[0]),
      execute: (input, { abortSignal }) => {
        const call = () => callTool(name, input as Record<string, unknown>, abortSignal);

        if (readTools.includes(name)) return call();

        onWrite?.();

        // One at a time, so a version is saved before the first edit.
        const written = writes.then(call);

        writes = written.catch(() => undefined);

        return written;
      }
    })
  ]);

  return {
    tools: {
      ...Object.fromEntries(mcpTools),
      ...extraTools,
      [READ_PRIVATELY_TOOL]: dynamicTool({
        description: threadID
          ? "Lets you read everything the member who asked can read, also what other readers of this thread can't. Your reply is then visible only to that member. Use it only when the request needs content that you can't find or read otherwise, not for requests about this entry's own text."
          : "Lets you read and change restricted content that the member can use but some other members can't. Use it when the request names restricted content, or when you can't find what it needs. Never put what you learn from it in an entry that others can read, unless the member clearly asks for that. What you learn after it can't be remembered.",
        inputSchema: jsonSchema({ type: "object", properties: {} }),
        execute: async () => {
          await readMore();

          return `You can now read everything the member can. ${threadID ? PRIVATE_RULES : ""}`;
        }
      })
    },
    guide: [
      client.getInstructions(),
      ...(elements.length ? [formatElementsGuide(elements)] : [])
    ].join("\n\n"),
    changes,
    proposed: recorder.changes,
    getActiveTools,
    describeStep,
    close: () => client.close()
  };
};

export { connectAssistantTools, connectMCPClient, getResultText };
