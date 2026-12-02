import { GUEST_PERMISSIONS } from "@andesine/contracts/entities";
import { useWorkspace } from "#web/context/workspace";
import {
  notifyExtensionStorage,
  notifyExtensionUpdate,
  setExtensionMember
} from "#web/lib/extensions";
import { type Component, onCleanup } from "solid-js";

/** Provides the current member's authority to running extensions. */
const ExtensionMember: Component = () => {
  const { currentWorkspace, subscribeToUpdates } = useWorkspace();

  onCleanup(
    setExtensionMember(() => {
      const workspace = currentWorkspace();

      return workspace
        ? {
            workspaceID: workspace.id,
            admin: workspace.admin,
            guest: workspace.guest,
            permissions: workspace.guest ? GUEST_PERMISSIONS : workspace.permissions
          }
        : null;
    })
  );
  onCleanup(
    subscribeToUpdates((event) => {
      if (event.action === "extension:update") notifyExtensionUpdate(event.data.id);

      if (event.action === "extension:storage") {
        notifyExtensionStorage(event.data.id, event.data.key, event.data.exists);
      }
    })
  );

  return null;
};

export { ExtensionMember };
