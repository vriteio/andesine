import { useWorkspace } from "#web/context/workspace";
import { extensionRuntimeQuery } from "#web/lib/data";
import { isExtensionChange, setPageContextResolver } from "#web/lib/extensions";
import { createAsync, revalidate } from "@solidjs/router";
import { type Component, onCleanup } from "solid-js";
import { runExtensions } from "./run-extensions";

/** Runs the workspace's active extension frontends. */
const ExtensionLoader: Component = () => {
  const { workspaceID, subscribeToUpdates, content } = useWorkspace();
  const runtime = createAsync(async () => {
    const id = workspaceID();

    return id ? extensionRuntimeQuery(id) : [];
  });

  runExtensions(runtime);
  onCleanup(
    subscribeToUpdates((event) => {
      if (isExtensionChange(event.action)) void revalidate(extensionRuntimeQuery.key);
    })
  );
  // Page conditions, e.g. of `openPage`, use the context's collection with publishing on.
  onCleanup(
    setPageContextResolver((ids) => {
      const entry = ids.entryID ? content.entries.get({ entryID: ids.entryID }) : null;
      const collectionID = ids.collectionID ?? entry?.collectionID ?? undefined;
      const publishingCollectionID =
        collectionID && content.getPublishingCollectionID(collectionID);

      return {
        ...ids,
        ...(collectionID && { collectionID }),
        ...(publishingCollectionID && { publishingCollectionID })
      };
    })
  );

  return null;
};

export { ExtensionLoader };
