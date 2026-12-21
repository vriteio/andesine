import { query } from "@solidjs/router";
import { client } from "#web/lib/api";

interface TrashEntryResult {
  result?: TrashEntry;
  error?: true;
}

type TrashItem = Awaited<ReturnType<typeof client.trash.list>>["data"][number];
type TrashEntry = Awaited<ReturnType<typeof client.trash.getEntry>>;

// Keyed by workspace, as the client follows the open one.
const trashQuery = query(
  async (_workspaceID: string) => (await client.trash.list({})).data,
  "trash"
);
const trashEntryQuery = query(async (id: string): Promise<TrashEntryResult> => {
  try {
    return { result: await client.trash.getEntry({ id }) };
  } catch {
    return { error: true };
  }
}, "trash-entry");

export { trashEntryQuery, trashQuery };
export type { TrashEntry, TrashItem };
