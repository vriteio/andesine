import { toGuestSurfaces, type ExtensionRuntime } from "@andesine/contracts/extensions";
import { toExtensionID } from "@andesine/contracts/primitives";
import { extensions } from "@andesine/server/database";
import { toElementViews, toGrant } from "#backend/lib/extensions/catalog";
import {
  isVisibleExtension,
  listInstalledExtensions,
  toManifestSurfaces
} from "#backend/lib/extensions/installed";
import { isGuestAuthorization, withAuthorization } from "#backend/lib/policy";
import { and, eq, isNull } from "drizzle-orm";

/** What the web app needs to run the workspace's active extensions in the member's browser. */
const listRuntime = withAuthorization<Record<never, never>, undefined, ExtensionRuntime[]>(
  { permissions: { session: true } },
  async ({ auth, database, workspaceID }) => {
    const rows = await listInstalledExtensions(
      database,
      and(
        eq(extensions.workspaceID, workspaceID),
        eq(extensions.enabled, true),
        isNull(extensions.disabledReason),
        isNull(extensions.uninstalledAt),
        isVisibleExtension(auth)
      )
    );

    const guest = isGuestAuthorization(auth);

    return rows.flatMap(({ extension, version }) => {
      const { manifest, artifacts } = version;
      const memberSurfaces = toManifestSurfaces(manifest);
      // Guests get element views, and only the surfaces the extension shows them.
      const surfaces = guest ? toGuestSurfaces(memberSurfaces) : memberSurfaces;
      const elementViews = toElementViews(manifest);
      const hidden =
        guest &&
        elementViews.length === 0 &&
        Object.values(surfaces).every((items) => items.length === 0);

      if (hidden) return [];

      return {
        id: toExtensionID(extension.id),
        name: extension.name,
        displayName: manifest.displayName,
        icon: manifest.icon ?? null,
        version: extension.version,
        generation: extension.generation,
        grant: toGrant(extension),
        artifacts: {
          frontend: artifacts.frontend,
          styles: artifacts.styles ?? null,
          icons: artifacts.icons ?? null
        },
        elementViews,
        ...surfaces
      };
    });
  }
);

export { listRuntime };
