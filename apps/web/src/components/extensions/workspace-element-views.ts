import { useWorkspace } from "#web/context/workspace";
import { extensionActiveViewsQuery } from "#web/lib/data";
import { isExtensionChange } from "#web/lib/extensions";
import { createAsync, revalidate } from "@solidjs/router";
import { onCleanup } from "solid-js";
import { createActiveElementViews, type HostElementViews } from "./element-views";

const createElementViews = (): HostElementViews => {
  const { workspaceID, subscribeToUpdates } = useWorkspace();
  const activeViews = createAsync(async () => {
    const id = workspaceID();

    return id ? extensionActiveViewsQuery(id) : [];
  });

  onCleanup(
    subscribeToUpdates((event) => {
      if (isExtensionChange(event.action)) void revalidate(extensionActiveViewsQuery.key);
    })
  );

  return createActiveElementViews(activeViews);
};

export { createElementViews };
