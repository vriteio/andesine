import { type CreateMCPServerOptions, findTrashItem } from "@andesine/mcp";
import type { createClient } from "@andesine/sdk";
import { type CommentProposalChange } from "@andesine/server/database";
import { type FieldInput, getSchemaChanges } from "./schema-changes";

interface ProposalInput {
  collection?: string;
  confirmedDataLoss?: boolean;
  discardDraft?: boolean;
  enable?: boolean;
  channel?: string;
  fields?: FieldInput[] | null;
  kind?: "entry" | "collection";
  name?: string;
  target?: string;
  to?: string;
  version?: string;
}
interface ProposalTarget {
  id?: string;
  path: string;
}
interface ChangeDescription {
  title: string;
  detail?: string;
  item?: ProposalTarget;
  destination?: ProposalTarget;
  fields?: CommentProposalChange["fields"];
  schemaHash?: CommentProposalChange["schemaHash"];
  input?: ProposalInput;
  newPath?: string;
}

type Client = ReturnType<typeof createClient>;
type FindTarget = (kind: "entry" | "collection", target: string) => Promise<ProposalTarget>;
type ToolName = NonNullable<CreateMCPServerOptions["tools"]>[number];

// Need confirmation: they affect the live site or remove content.
const CONFIRMED_TOOLS: ToolName[] = ["set_schema", "delete", "publish", "unpublish"];
// Need confirmation only when they can remove content.
const PROPOSAL_TOOLS: ToolName[] = [...CONFIRMED_TOOLS, "move", "revert_version"];
const MAX_CHANGES = 50;
const TRASH_PATTERN = /^\/\.trash(\/|$)/i;

const joinPath = (parent: string, name: string) => `${parent === "/" ? "" : parent}/${name}`;
const getParentPath = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";
const hasSameSchema = async (paths: string[], client: Client): Promise<boolean> => {
  const [from, to] = await Promise.all(
    paths.map(async (path) => {
      if (path === "/") return;

      return (await client.schemas.get({ collectionPath: path })).effective?.hash;
    })
  );

  return from === to;
};
const getSchemaHash = async (client: Client, collectionID: string): Promise<string | null> => {
  const { local } = await client.schemas.get({ collectionID });

  return local?.enabled ? local.draftHash : null;
};
const describeMove = async (
  { kind = "entry", target, name, to }: ProposalInput,
  find: FindTarget,
  client: Client,
  changesPlaces: boolean
): Promise<ChangeDescription> => {
  const trashItem = await findTrashItem({ client }, target!, kind, true);

  if (!trashItem && !name && !to) throw new Error("Set name, to, or both");

  const item = trashItem ?? (await find(kind, target!));
  const parent = to ? await find("collection", to) : undefined;
  const newPath = joinPath(
    parent?.path ?? getParentPath(item.path),
    name ?? item.path.slice(item.path.lastIndexOf("/") + 1)
  );
  const place = parent?.path === "/" ? "the top level" : parent?.path;

  if (trashItem) {
    return {
      title: `Restore ${trashItem.path}${place ? ` to ${place}` : ""}${name ? ` as ${name}` : ""}`,
      detail: "Content that doesn't fit the schema of its place can be removed. Versions keep it.",
      destination: parent,
      input: {
        target: trashItem.id,
        ...(parent && { to: parent.id ?? parent.path }),
        confirmedDataLoss: true
      },
      newPath
    };
  }

  const paths = [getParentPath(item.path), parent?.path ?? "/"];
  const isSafe = !to || (!changesPlaces && (await hasSameSchema(paths, client)));

  return {
    title: parent
      ? `Move ${item.path} to ${place}${name ? ` as ${name}` : ""}`
      : `Rename ${item.path} to ${name}`,
    detail: isSafe
      ? undefined
      : "Content that doesn't fit the schema of the new place can be removed. Versions keep it.",
    item,
    destination: parent,
    input: {
      target: item.id ?? item.path,
      ...(parent && { to: parent.id ?? parent.path, confirmedDataLoss: true })
    },
    newPath
  };
};
const describeSetSchema = async (
  input: ProposalInput,
  find: FindTarget,
  client: Client
): Promise<ChangeDescription> => {
  const item = await find("collection", input.collection!);
  const { local, effective } = item.id
    ? await client.schemas.get({ collectionID: item.id })
    : { local: null, effective: null };
  const inheritedIDs = new Set(
    effective?.definition.fields.flatMap(({ id, source }) => (source.inherited ? [id] : []))
  );
  const fields = input.fields ?? null;
  const ownFields = fields?.filter(({ id }) => !id || !inheritedIDs.has(id)) ?? null;
  const currentFields = local?.enabled ? (local.draft?.fields ?? []) : [];

  return {
    title: `${fields ? "Set" : "Remove"} the schema of ${item.path}`,
    item,
    fields: getSchemaChanges(ownFields, currentFields),
    schemaHash: item.id && local?.enabled ? local.draftHash : null,
    input: { collection: item.id ?? item.path, discardDraft: true }
  };
};
const describeChange = async (
  tool: string,
  input: ProposalInput,
  find: FindTarget,
  client: Client,
  changesPlaces: boolean
): Promise<ChangeDescription> => {
  if (tool === "move") return describeMove(input, find, client, changesPlaces);
  if (tool === "set_schema") return describeSetSchema(input, find, client);

  if (tool === "revert_version") {
    return {
      title: "Restore a saved schema version",
      detail: "Content that doesn't fit that schema can be removed. Versions keep it."
    };
  }

  const item = await find(input.kind!, input.target!);
  const { id, path } = item;
  const isTree = input.kind === "collection";
  const name = `${path}${isTree ? " and everything in it" : ""}`;
  const channel = input.channel === "published" ? "" : ` in the channel ${input.channel}`;
  const target = { target: id ?? path };

  if (tool === "delete") return { title: `Delete ${name}`, item, input: target };
  if (tool === "unpublish") return { title: `Unpublish ${name}${channel}`, item, input: target };

  const details = [
    input.enable ? "Turns on publishing for the collection." : "",
    input.version ? `Publishes the saved version ${input.version}, not the current content.` : ""
  ];

  return {
    title: `Publish ${name}${channel}`,
    detail: details.filter(Boolean).join("\n"),
    item,
    input: target
  };
};
const createProposalRecorder = (client: Client) => {
  const changes: CommentProposalChange[] = [];
  const newPaths = new Set<string>();

  let queue: Promise<unknown> = Promise.resolve();

  const find: FindTarget = async (kind, target) => {
    if (TRASH_PATTERN.test(target)) throw new Error("A proposal can't change items in the trash");
    if (kind === "collection" && target === "/") return { path: "/" };

    // An earlier change can put a new item at an old one's path.
    if (newPaths.has(target)) return { path: target };

    if (kind === "entry") {
      const { id, path } = await client.entries.get(
        target.startsWith("/") ? { path: target } : { id: target }
      );

      return { id, path };
    }

    const { id, path } = await client.collections.get(
      target.startsWith("/") ? { collectionPath: target } : { collectionID: target }
    );

    return { id, path };
  };
  const record = async (tool: string, input: Record<string, unknown>) => {
    if (changes.length >= MAX_CHANGES) {
      throw new Error(`A proposal has at most ${MAX_CHANGES} changes`);
    }

    const changesPlaces = changes.some(({ tool: earlier, item }) => {
      return (
        ["set_schema", "revert_version"].includes(earlier) ||
        (earlier === "move" && !item?.id.startsWith("ent_"))
      );
    });
    const change = await describeChange(tool, input as ProposalInput, find, client, changesPlaces);
    const { item, destination } = change;

    changes.push({
      tool,
      input: { ...input, ...change.input },
      title: change.title,
      detail: change.detail || null,
      ...(item?.id && item.path !== "/" && { item: { id: item.id, path: item.path } }),
      ...(destination?.id &&
        destination.path !== "/" && {
          destination: { id: destination.id, path: destination.path }
        }),
      ...(change.fields && { fields: change.fields, schemaHash: change.schemaHash }),
      done: false
    });

    if (change.newPath) newPaths.add(change.newPath);

    return { proposed: change.title, applied: false, waitsFor: "a click of the member in the app" };
  };

  return {
    changes,
    /** In call order, as later changes can use earlier paths. */
    add: (tool: string, input: Record<string, unknown>) => {
      const added = queue.then(() => record(tool, input));

      queue = added.catch(() => undefined);

      return added;
    }
  };
};

export { CONFIRMED_TOOLS, createProposalRecorder, getSchemaHash, PROPOSAL_TOOLS };
