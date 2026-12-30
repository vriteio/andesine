import { createAssetStorage } from "@andesine/server/assets";
import { config } from "#backend/lib/config";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ORPCError } from "@orpc/server";

interface AssetFile {
  objectKey: string;
  format: string;
}

const assetStorage = createAssetStorage(config);
const DEFAULT_ASSET_URL_LIFETIME = 60;
const requireAssetStorage = () => {
  if (!assetStorage) {
    throw new ORPCError("SERVICE_UNAVAILABLE", {
      message: "Image storage is not configured",
      data: {
        hints: [
          "Ask the instance administrator to configure image storage before uploading or reading images."
        ]
      }
    });
  }
  return assetStorage;
};
const getAssetFileURL = (file: AssetFile, expiresIn: number): Promise<string> => {
  const storage = requireAssetStorage();

  return getSignedUrl(
    storage.client,
    new GetObjectCommand({
      Bucket: storage.bucket,
      Key: file.objectKey,
      ResponseContentType: `image/${file.format}`,
      ResponseCacheControl: "private, no-store",
      ResponseContentDisposition: "inline"
    }),
    { expiresIn }
  );
};
const getAssetOrigin = async (): Promise<string | null> => {
  if (!assetStorage) return null;

  const command = new GetObjectCommand({ Bucket: assetStorage.bucket, Key: "origin" });

  return new URL(await getSignedUrl(assetStorage.client, command)).origin;
};

export { DEFAULT_ASSET_URL_LIFETIME, getAssetFileURL, getAssetOrigin, requireAssetStorage };
