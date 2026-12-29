import { createAsync, useParams, useSearchParams } from "@solidjs/router";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { trashQuery } from "#web/lib/data";
import { useTrashActions } from "../../side-panel/explorer/trash-context";
import { type Command, confirmWith, onlyIf, withGroup } from "./command";

const useTrashCommands = () => {
  const params = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const palette = usePalette();
  const actions = useTrashActions();
  const { workspaceID } = useWorkspace();
  const items = createAsync(
    async () => {
      const isNeeded = palette.opened() && Boolean(searchParams.trash);

      return isNeeded ? trashQuery(workspaceID()).catch(() => []) : [];
    },
    { initialValue: [] }
  );

  return (): Command[] => {
    const item = searchParams.trash ? items.latest.find(({ id }) => id === params.slug) : undefined;

    if (!item || actions.pending()) return [];

    return withGroup(item.name, [
      {
        id: "restore_entry",
        label: "Restore",
        icon: "i-lucide:undo-2",
        run: () => actions.restore([item])
      },
      ...onlyIf(!item.published, {
        id: "delete_entry_permanently",
        label: "Delete permanently",
        icon: "i-lucide:trash-2",
        input: confirmWith("Delete it for good? This can't be undone.", "i-lucide:trash-2"),
        run: () => actions.remove([item])
      })
    ]);
  };
};

export { useTrashCommands };
