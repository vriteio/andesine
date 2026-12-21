import { IconButton, Tooltip } from "@andesine/components";
import { createAsync, useParams } from "@solidjs/router";
import { type Component, createSignal, Show } from "solid-js";
import { ActionConfirmationDialog } from "#web/components/action-confirmation-dialog";
import { useWorkspace } from "#web/context/workspace";
import { trashQuery } from "#web/lib/data";
import { PUBLISHED_TRASH_REASON, useTrashActions } from "../side-panel/explorer/trash-context";

/** Restore and Delete permanently for the open deleted entry, as in the explorer's menu. */
const TrashEntryActions: Component = () => {
  const { workspaceID } = useWorkspace();
  const params = useParams<{ slug?: string }>();
  const actions = useTrashActions();
  const items = createAsync(() => trashQuery(workspaceID()));
  const [deleting, setDeleting] = createSignal(false);
  const item = () => items.latest?.find(({ id }) => id === params.slug);
  const deleteLabel = () => {
    return item()?.published ? PUBLISHED_TRASH_REASON : "Delete permanently";
  };

  return (
    <Show when={item()}>
      {(current) => (
        <>
          <Tooltip content="Restore" placement="bottom" fixed>
            <IconButton
              icon="i-lucide:undo-2"
              variant="ghost"
              disabled={actions.pending()}
              onClick={() => actions.restore([current()])}
              aria-label="Restore"
            />
          </Tooltip>
          <Tooltip content={deleteLabel()} placement="bottom" fixed>
            <IconButton
              icon="i-lucide:trash-2"
              variant="ghost"
              disabled={actions.pending() || current().published}
              onClick={() => setDeleting(true)}
              aria-label="Delete permanently"
            />
          </Tooltip>
          <ActionConfirmationDialog
            opened={deleting()}
            title="Delete permanently?"
            description={<>This entry will be removed for good.</>}
            affected={[
              {
                id: current().id,
                icon: "i-lucide:file-text",
                label: current().name
              }
            ]}
            warning="This can't be undone."
            action={{
              color: "danger",
              label: "Delete permanently",
              loading: actions.pending(),
              onClick: async () => {
                await actions.remove([current()]);
                setDeleting(false);
              }
            }}
            onClose={() => setDeleting(false)}
          />
        </>
      )}
    </Show>
  );
};

export { TrashEntryActions };
