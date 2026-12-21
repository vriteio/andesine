import { createAsync, revalidate, useParams } from "@solidjs/router";
import { type Component, createMemo, onCleanup } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { trashEntryQuery, trashQuery } from "#web/lib/data";
import { isTrashChange } from "../side-panel/explorer/trash-context";
import { createEntryImages } from "../editor/images";
import { useEditorLinks } from "../editor/links";
import { VersionPreviewPane } from "../version-history/preview-pane";

/** A deleted entry, read-only; the toolbar and the explorer menu restore or remove it. */
const TrashPreviewPane: Component = () => {
  const { currentWorkspace, currentSession, subscribeToUpdates } = useWorkspace();
  const params = useParams<{ slug?: string }>();
  const links = useEditorLinks(() => currentWorkspace()?.id ?? "");
  const response = createAsync(async () => {
    return params.slug ? trashEntryQuery(params.slug) : undefined;
  });
  // Read-only and uncached, as the entry isn't part of the working content.
  const images = createMemo(() => {
    const workspaceID = currentWorkspace()?.id;
    const userID = currentSession()?.user.id;
    const entryID = params.slug;

    if (!workspaceID || !userID || !entryID) return undefined;

    return createEntryImages({ workspaceID, userID, entryID, cache: false, enabled: () => false });
  });
  const entry = () => {
    const result = response()?.result;

    return result?.id === params.slug ? result : undefined;
  };

  // A restore or permanent delete, also in another tab, takes the entry out of the trash.
  const unsubscribe = subscribeToUpdates((event) => {
    if (isTrashChange(event.action)) void revalidate([trashEntryQuery.key, trashQuery.key]);
  });

  onCleanup(unsubscribe);

  return (
    <div class="flex min-h-0 w-full flex-1 flex-col">
      <VersionPreviewPane
        version={() => {
          const deleted = entry();

          return deleted ? { document: deleted.content } : undefined;
        }}
        versionError={() => Boolean(response()?.error)}
        versionUnavailableDescription="This entry is no longer in the trash."
        currentDocument={() => undefined}
        currentError={() => false}
        currentUnavailableDescription=""
        links={links}
        images={images()}
      />
    </div>
  );
};

export { TrashPreviewPane };
