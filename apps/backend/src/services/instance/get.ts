import {
  API_VERSION,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_BULK_ITEMS,
  MAX_SEARCH_RESULTS
} from "@andesine/contracts/limits";
import { type instanceInfoType } from "@andesine/contracts/instance";
import type * as z from "zod";
import { config } from "#backend/lib/config";
import { getAssetOrigin } from "#backend/lib/assets/client";
import { getAssetStorageLimit } from "#backend/lib/assets/quota";
import { type SessionData } from "#backend/lib/policy";

const getInstance = async ({
  auth
}: {
  auth: SessionData;
}): Promise<z.infer<typeof instanceInfoType>> => ({
  apiVersion: API_VERSION,
  appURL: config.PUBLIC_APP_URL,
  // Without it, only the images of entry views are missing.
  imageOrigin: await getAssetOrigin().catch(() => null),
  extensionOrigin:
    config.PUBLIC_EXTENSIONS_ENABLED && config.EXTENSIONS_REGISTRY_URL
      ? new URL(config.EXTENSIONS_REGISTRY_URL).origin
      : null,
  features: {
    imageStorage: Boolean(config.ASSET_S3_BUCKET),
    semanticSearch: Boolean(
      config.TYPESENSE_URL &&
      config.TYPESENSE_API_KEY &&
      config.AI_API_KEY &&
      config.SEARCH_EMBEDDING_MODEL
    ),
    aiAnswers: Boolean(
      config.TYPESENSE_URL &&
      config.TYPESENSE_API_KEY &&
      config.AI_API_KEY &&
      config.SEARCH_EMBEDDING_MODEL &&
      config.SEARCH_ASK_MODEL
    ),
    aiAnswerStreaming: Boolean(
      config.TYPESENSE_URL &&
      config.TYPESENSE_API_KEY &&
      config.AI_API_KEY &&
      config.SEARCH_EMBEDDING_MODEL &&
      config.SEARCH_ASK_MODEL
    )
  },
  limits: {
    maxUploadBytes: config.ASSET_MAX_UPLOAD_BYTES,
    assetStorageBytes: getAssetStorageLimit(auth.subscriptionPlan),
    defaultPageSize: DEFAULT_PAGE_SIZE,
    maxPageSize: MAX_PAGE_SIZE,
    maxBulkItems: MAX_BULK_ITEMS,
    maxSearchResults: MAX_SEARCH_RESULTS
  }
});

export { getInstance };
