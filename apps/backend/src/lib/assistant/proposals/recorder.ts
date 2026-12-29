import {
  assertOnePlace,
  type CreateMCPServerOptions,
  createTrashFinder,
  findComment,
  getUnpublishedChanges
} from "@andesine/mcp";
import type { createClient } from "@andesine/sdk";
import { type CommentProposalChange } from "@andesine/server/database";
import { type FieldInput, getSchemaChanges } from "./schema-changes";

interface ProposalInput {
  access?: "view" | "comment";
  after?: string;
  before?: string;
  collection?: string;
  comment?: string;
  confirmedDataLoss?: boolean;
  discardDraft?: boolean;
  email?: string;
  enable?: boolean;
  entry?: string;
  expiresAt?: string | null;
  channel?: string;
  fields?: FieldInput[] | null;
  items?: string[];
  kind?: "entry" | "collection";
  name?: string;
  root?: string;
  snapshotID?: string;
  targets?: string[];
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
type FindTrashItem = ReturnType<typeof createTrashFinder>;
type ToolName = NonNullable<CreateMCPServerOptions["tools"]>[number];

// Need confirmation: they affect the live site or people outside, or remove content.
const CONFIRMED_TOOLS: ToolName[] = [
  "set_schema",
  "delete",
  "publish",
  "unpublish",
  "discard_changes",
  "share_entry",
  "remove_share",
  "delete_comment"
];
// Need confirmation only when they can remove content.
const PROPOSAL_TOOLS: ToolName[] = [...CONFIRMED_TOOLS, "move", "revert_version"];
// Each call makes a snapshot, which can rebuild sites and ends discards of the earlier one.
const SNAPSHOT_TOOLS = ["publish", "unpublish"];
// Changes of these are applied in one call.
const BULK_TOOLS = [...SNAPSHOT_TOOLS, "discard_changes"];
const MAX_CHANGES = 50;
const MAX_COMMENT_LENGTH = 200;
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
  { kind = "entry", targets: [target] = [], name, to, before, after }: ProposalInput,
  find: FindTarget,
  findTrashItem: FindTrashItem,
  client: Client,
  changesPlaces: boolean
): Promise<ChangeDescription> => {
  const trashItem = await findTrashItem(target, kind, true);
  const siblingTarget = before ?? after;

  assertOnePlace({ to, before, after });

  if (!trashItem && !name && !to && !siblingTarget) {
    throw new Error("Set name, a place (to, before, or after), or both");
  }

  const item = trashItem ?? (await find(kind, target));
  const sibling = siblingTarget ? await find(kind, siblingTarget) : undefined;
  const parentTarget = sibling ? getParentPath(sibling.path) : to;
  const parent = parentTarget ? await find("collection", parentTarget) : undefined;
  const placeInput = sibling
    ? { [before ? "before" : "after"]: sibling.id ?? sibling.path }
    : parent && { to: parent.id ?? parent.path };
  const newPath = joinPath(
    parent?.path ?? getParentPath(item.path),
    name ?? item.path.slice(item.path.lastIndexOf("/") + 1)
  );
  const parentPlace = parent?.path === "/" ? "the top level" : parent?.path;
  const place = sibling
    ? `${parentPlace}, ${before ? "before" : "after"} ${sibling.path}`
    : parentPlace;

  if (trashItem) {
    return {
      title: `Restore ${trashItem.path}${place ? ` to ${place}` : ""}${name ? ` as ${name}` : ""}`,
      detail: "Content that doesn't fit the schema of its place can be removed. Versions keep it.",
      destination: parent,
      input: {
        targets: [trashItem.id],
        ...placeInput,
        confirmedDataLoss: true
      },
      newPath
    };
  }

  const paths = [getParentPath(item.path), parent?.path ?? "/"];
  const isSafe = !parent || (!changesPlaces && (await hasSameSchema(paths, client)));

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
      targets: [item.id ?? item.path],
      ...(parent && { ...placeInput, confirmedDataLoss: true })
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
/** One description for each item, from one read of the channel. */
const describeDiscard = async (
  { items = [], channel = "published", root: rootID }: ProposalInput,
  client: Client
): Promise<ChangeDescription[]> => {
  const content = await client.publishing.getChannelContent({ channel, collectionID: rootID! });
  const root = content.collections.find(({ collectionID }) => collectionID === rootID);
  const isNested = content.collections.some(({ collectionID }) => collectionID === root?.parentID);

  if (isNested) {
    throw new Error("root must be the one that get_publish_status returns, not a collection in it");
  }

  const pending = getUnpublishedChanges(content, rootID!);

  return items.map((id) => {
    const change = pending.find((item) => item.id === id);
    const collection = content.collections.find(({ collectionID }) => collectionID === id);
    const nested = collection
      ? getUnpublishedChanges(content, id).filter((item) => item.id !== id)
      : [];
    const removed = new Set(nested.filter(({ isNew }) => isNew).map(({ name }) => name));
    const path = `/${change?.name ?? collection?.name}`;

    if (!change && !nested.length) throw new Error(`${id} has no unpublished changes`);
    if (change && !change.canDiscard) throw new Error(`You can't discard the changes of ${id}`);

    return {
      title: `Discard the unpublished changes of ${path}`,
      detail: [
        "Drafts go back to what is published. Versions keep the current content.",
        change?.isNew ? "What isn't published yet moves to the trash." : "",
        removed.size ? `These items in it also move to the trash: ${[...removed].join(", ")}.` : ""
      ]
        .filter(Boolean)
        .join("\n"),
      item: { id, path },
      input: { snapshotID: content.snapshotID }
    };
  });
};
const describeShare = async (
  { entry, email, access, expiresAt }: ProposalInput,
  find: FindTarget
): Promise<ChangeDescription> => {
  const item = await find("entry", entry!);
  const rights = access === "comment" ? "read it, comment and suggest changes" : "read it";
  const defaultEnd =
    expiresAt === null
      ? "The share has no end date."
      : "An existing share keeps its end date if it hasn't passed. Otherwise, the share has no end date.";

  return {
    title: `Share ${item.path} ${email ? `with ${email}` : "by link"}`,
    detail: [
      email
        ? `They get an email and can ${rights}.`
        : `Anyone with the link can ${rights}. Copy the link from the entry's Share dialog.`,
      expiresAt ? `The share ends on ${expiresAt.slice(0, 10)}.` : defaultEnd
    ].join("\n"),
    item,
    input: { entry: item.id }
  };
};
const describeCommentDeletion = async (
  input: ProposalInput,
  find: FindTarget,
  client: Client
): Promise<ChangeDescription> => {
  const item = await find("entry", input.entry!);
  const { comment, deletesThread } = await findComment(client, item.id!, input.comment!);
  const { content } = comment;
  const isCut = content.length > MAX_COMMENT_LENGTH;

  return {
    title: `Delete a comment${deletesThread ? " thread" : ""} on ${item.path}`,
    detail: `${content.slice(0, MAX_COMMENT_LENGTH)}${isCut ? "…" : ""}`,
    item,
    input: { entry: item.id }
  };
};
const describeChange = async (
  tool: string,
  input: ProposalInput,
  find: FindTarget,
  findTrashItem: FindTrashItem,
  client: Client,
  changesPlaces: boolean
): Promise<ChangeDescription> => {
  if (tool === "move") return describeMove(input, find, findTrashItem, client, changesPlaces);
  if (tool === "set_schema") return describeSetSchema(input, find, client);
  if (tool === "share_entry") return describeShare(input, find);
  if (tool === "delete_comment") return describeCommentDeletion(input, find, client);

  if (tool === "remove_share") {
    const item = await find("entry", input.entry!);

    return {
      title: `Stop sharing ${item.path} ${input.email ? `with ${input.email}` : "by link"}`,
      detail: "People lose access at once.",
      item,
      input: { entry: item.id }
    };
  }

  if (tool === "revert_version") {
    return {
      title: "Restore a saved schema version",
      detail: "Content that doesn't fit that schema can be removed. Versions keep it."
    };
  }

  const item = await find(input.kind!, input.targets![0]);
  const { id, path } = item;
  const isTree = input.kind === "collection";
  const name = `${path}${isTree ? " and everything in it" : ""}`;
  const channel = input.channel === "published" ? "" : ` in the channel ${input.channel}`;
  const target = { targets: [id ?? path] };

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
    const { targets, items } = input as ProposalInput;
    // One change for each target or item, so the member sees each one.
    const inputs = targets?.map((target) => ({ ...input, targets: [target] })) ??
      items?.map((item) => ({ ...input, items: [item] })) ?? [input];

    if (changes.length + inputs.length > MAX_CHANGES) {
      throw new Error(`A proposal has at most ${MAX_CHANGES} changes`);
    }

    // Applied one by one, each directly after the sibling, so the last goes first.
    if (tool === "move" && input.after) inputs.reverse();

    const hasSingleInput = Boolean(input.name && tool === "move") || Boolean(input.version);

    if (hasSingleInput && inputs.length > 1) {
      throw new Error("name and version need exactly one target");
    }

    const hasOldSnapshot =
      tool === "discard_changes" &&
      changes.some((change) => {
        return SNAPSHOT_TOOLS.includes(change.tool) && change.input.channel === input.channel;
      });

    if (hasOldSnapshot) {
      throw new Error(
        "Discarding can't follow a publish or unpublish in the same proposal. The member must confirm what waits, then ask for it again."
      );
    }

    const changesPlaces = changes.some(({ tool: earlier, item }) => {
      return (
        ["set_schema", "revert_version"].includes(earlier) ||
        (earlier === "move" && !item?.id.startsWith("ent_"))
      );
    });
    const findTrashItem = createTrashFinder({ client });
    const isDiscard = tool === "discard_changes";
    const described = isDiscard ? await describeDiscard(input, client) : [];

    // All first, so a wrong target adds nothing.
    for (const single of isDiscard ? [] : inputs) {
      described.push(
        await describeChange(
          tool,
          single as ProposalInput,
          find,
          findTrashItem,
          client,
          changesPlaces
        )
      );
    }

    for (const [index, change] of described.entries()) {
      const { item, destination } = change;

      changes.push({
        tool,
        input: { ...inputs[index], ...change.input },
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
    }

    return {
      proposed: described.map(({ title }) => title),
      applied: false,
      waitsFor: "a click of the member in the app"
    };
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

export { BULK_TOOLS, CONFIRMED_TOOLS, createProposalRecorder, getSchemaHash, PROPOSAL_TOOLS };
