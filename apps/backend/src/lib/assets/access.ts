import {
  assetUploads,
  assets,
  entries,
  workspaces,
  type DatabaseTransaction as Database
} from "@andesine/server/database";
import { type ServiceResolveContext } from "#backend/lib/policy";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";

interface AssetInput {
  assetID: string;
  entryID?: string;
  urlExpiresIn?: number;
}

const loadAssetWorkspace = async (database: Database, workspaceID: string) => {
  const [workspace] = await database
    .select({ deletingAt: workspaces.deletingAt, subscriptionPlan: workspaces.subscriptionPlan })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceID));

  if (!workspace || workspace.deletingAt) {
    throw new ORPCError("NOT_FOUND", { message: "Workspace is not available" });
  }
  return workspace;
};
const loadAssetUpload = async ({
  database,
  workspaceID,
  input
}: ServiceResolveContext<AssetInput>) => {
  await loadAssetWorkspace(database, workspaceID);
  const [row] = await database
    .select({ asset: assets, upload: assetUploads, collectionID: entries.collectionID })
    .from(assets)
    .innerJoin(assetUploads, eq(assetUploads.assetID, assets.id))
    .innerJoin(
      entries,
      and(
        eq(entries.id, assetUploads.entryID),
        eq(entries.workspaceID, workspaceID),
        isNull(entries.deletedAt)
      )
    )
    .where(and(eq(assets.id, toUUID(input.assetID)), eq(assets.workspaceID, workspaceID)));

  if (!row || row.upload.expiresAt <= new Date() || row.asset.status === "deleting") {
    throw new ORPCError("NOT_FOUND", {
      message: "Upload is not available",
      data: {
        hints: [
          "Check the assetID and entry access. If the upload expired, register a new upload with a new assetID."
        ]
      }
    });
  }
  return row;
};

export { loadAssetUpload, loadAssetWorkspace };
export type { AssetInput };
