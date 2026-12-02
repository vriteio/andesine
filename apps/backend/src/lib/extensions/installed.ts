import { hasGuestSurfaces, type ExtensionVersionManifest } from "@andesine/contracts/extensions";
import { ORPCError } from "@orpc/server";
import { toUUID } from "@andesine/contracts/primitives";
import {
  extensionDevelopmentVersions,
  extensionRegistryVersions,
  extensions,
  type DatabaseClient
} from "@andesine/server/database";
import { config } from "#backend/lib/config";
import { getUserAuthorization, isGuestAuthorization, type SessionData } from "#backend/lib/policy";
import { and, asc, eq, or, type SQL } from "drizzle-orm";

interface InstalledExtension {
  extension: typeof extensions.$inferSelect;
  version: ExtensionVersionManifest;
}

/** Extensions with their active registry or development version; others are left out. */
const listInstalledExtensions = async (
  database: DatabaseClient,
  where: SQL | undefined
): Promise<InstalledExtension[]> => {
  const rows = await database
    .select({
      extension: extensions,
      registry: extensionRegistryVersions.manifest,
      development: extensionDevelopmentVersions.manifest
    })
    .from(extensions)
    .leftJoin(
      extensionRegistryVersions,
      and(
        eq(extensionRegistryVersions.name, extensions.name),
        eq(extensionRegistryVersions.version, extensions.version)
      )
    )
    .leftJoin(
      extensionDevelopmentVersions,
      and(
        eq(extensionDevelopmentVersions.extensionID, extensions.id),
        eq(extensionDevelopmentVersions.version, extensions.version)
      )
    )
    .where(where)
    .orderBy(asc(extensions.name));

  return rows.flatMap(({ extension, registry, development }) => {
    const version = registry ?? development;

    return version ? [{ extension, version }] : [];
  });
};
/** Development extensions are visible only to their developer, while development is enabled. */
const isVisibleExtension = (auth: SessionData): SQL => {
  const isRegistryExtension = eq(extensions.development, false);
  const memberID = getUserAuthorization(auth)?.memberID;

  if (!config.EXTENSIONS_DEVELOPMENT_ENABLED || !memberID) return isRegistryExtension;

  return or(isRegistryExtension, eq(extensions.developerID, toUUID(memberID)))!;
};

const toManifestSurfaces = (manifest: ExtensionVersionManifest["manifest"]) => {
  return {
    blockActions: manifest.blockActions,
    panels: manifest.panels,
    pages: manifest.pages ?? []
  };
};
const isGuestExtension = (manifest: ExtensionVersionManifest["manifest"]): boolean => {
  return hasGuestSurfaces(toManifestSurfaces(manifest));
};
const assertGuestExtension = (
  auth: SessionData,
  manifest: ExtensionVersionManifest["manifest"] | null
): void => {
  const allowed = !isGuestAuthorization(auth) || (manifest && isGuestExtension(manifest));

  if (allowed) return;

  throw new ORPCError("NOT_FOUND", { message: "Extension not found" });
};

export {
  assertGuestExtension,
  isGuestExtension,
  listInstalledExtensions,
  isVisibleExtension,
  toManifestSurfaces
};
export type { InstalledExtension };
