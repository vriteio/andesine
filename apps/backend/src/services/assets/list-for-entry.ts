import { toAssetID, toUUID } from "@andesine/contracts/primitives";
import { assetFiles, assets, entries, entryAssets } from "@andesine/server/database";
import { DEFAULT_ASSET_URL_LIFETIME, getAssetFileURL } from "#backend/lib/assets/client";
import { withAuthorization } from "#backend/lib/policy";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";

interface ListEntryAssetsInput {
  entryID: string;
  urlExpiresIn?: number;
}
interface EntryAsset {
  assetID: string;
  url: string;
}

const listEntryAssets = withAuthorization<
  ListEntryAssetsInput,
  { collectionID: string | null },
  EntryAsset[]
>(
  {
    actions: ({ input, resolved }) => ({
      entries: [
        { action: "entry:read", collectionID: resolved.collectionID, entryID: input.entryID }
      ]
    }),
    resolve: async ({ database, input, workspaceID }) => {
      const [entry] = await database
        .select({ collectionID: entries.collectionID })
        .from(entries)
        .where(
          and(
            eq(entries.id, toUUID(input.entryID)),
            eq(entries.workspaceID, workspaceID),
            isNull(entries.deletedAt)
          )
        );

      if (!entry) throw new ORPCError("NOT_FOUND", { message: "Entry not found" });

      return entry;
    }
  },
  async ({ database, input, workspaceID }) => {
    const files = await database
      .select({
        assetID: assetFiles.assetID,
        objectKey: assetFiles.objectKey,
        format: assetFiles.format
      })
      .from(entryAssets)
      .innerJoin(assets, eq(assets.id, entryAssets.assetID))
      .innerJoin(assetFiles, eq(assetFiles.assetID, assets.id))
      .where(
        and(
          eq(entryAssets.entryID, toUUID(input.entryID)),
          or(isNull(entryAssets.pendingUntil), gt(entryAssets.pendingUntil, new Date())),
          eq(assets.workspaceID, workspaceID),
          eq(assets.status, "ready"),
          eq(assetFiles.variant, "display")
        )
      );

    const expiresIn = input.urlExpiresIn ?? DEFAULT_ASSET_URL_LIFETIME;

    return Promise.all(
      files.map(async ({ assetID, ...file }) => {
        return { assetID: toAssetID(assetID), url: await getAssetFileURL(file, expiresIn) };
      })
    );
  }
);

export { listEntryAssets };
