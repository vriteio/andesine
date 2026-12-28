import { instanceContract } from "./instance";
import { DEFAULT_MAX_UPLOAD_BYTES } from "../assets/values";
import { createAssetsContract } from "./assets";
import { assistantContract } from "./assistant";
import { authContract } from "./auth";
import { billingContract } from "./billing";
import { collectionsContract } from "./collections";
import { commentsContract } from "./comments";
import { contentContract } from "./content";
import { entriesContract } from "./entries";
import { trashContract } from "./trash";
import { extensionsContract } from "./extensions";
import { groupsContract } from "./groups";
import { keysContract } from "./keys";
import { membershipsContract } from "./memberships";
import { publishingContract } from "./publishing";
import { rolesContract } from "./roles";
import { schemaMigrationsContract } from "./schema-migrations";
import { schemaVersionsContract } from "./schema-versions";
import { schemasContract } from "./schemas";
import { searchContract } from "./search";
import { sharesContract } from "./shares";
import { syncContract } from "./sync";
import { versionsContract } from "./versions";
import { typeMetadataContract } from "./type-metadata";
import { workspacesContract } from "./workspaces";
import { webhooksContract } from "./webhooks";
import { notificationsContract } from "./notifications";

interface APIContractOptions {
  maxUploadBytes?: number;
}

const createAPIContract = (options: APIContractOptions = {}) => ({
  assets: createAssetsContract(options.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES),
  assistant: assistantContract,
  auth: authContract,
  instance: instanceContract,
  entries: entriesContract,
  trash: trashContract,
  extensions: extensionsContract,
  groups: groupsContract,
  collections: collectionsContract,
  comments: commentsContract,
  content: contentContract,
  billing: billingContract,
  keys: keysContract,
  webhooks: webhooksContract,
  roles: rolesContract,
  search: searchContract,
  shares: sharesContract,
  schemas: schemasContract,
  schemaMigrations: schemaMigrationsContract,
  schemaVersions: schemaVersionsContract,
  memberships: membershipsContract,
  notifications: notificationsContract,
  publishing: publishingContract,
  workspaces: workspacesContract,
  versions: versionsContract,
  typeMetadata: typeMetadataContract,
  sync: syncContract
});

type APIContract = ReturnType<typeof createAPIContract>;

export { createAPIContract };
export type { APIContract, APIContractOptions };
