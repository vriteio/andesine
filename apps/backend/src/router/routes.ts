import { instanceRouter } from "./instance";
import { assetsRouter } from "./assets";
import { assistantRouter } from "./assistant";
import { authRouter } from "./auth";
import { billingRouter } from "./billing";
import { collectionsRouter } from "./collections";
import { contentRouter } from "./content";
import { entriesRouter } from "./entries";
import { trashRouter } from "./trash";
import { extensionsRouter } from "./extensions";
import { groupsRouter } from "./groups";
import { api } from "./implement";
import { keysRouter } from "./keys";
import { membershipsRouter } from "./memberships";
import { notificationsRouter } from "./notifications";
import { publishingRouter } from "./publishing";
import { rolesRouter } from "./roles";
import { schemaMigrationsRouter } from "./schema-migrations";
import { schemaVersionsRouter } from "./schema-versions";
import { schemasRouter } from "./schemas";
import { searchRouter } from "./search";
import { sharesRouter } from "./shares";
import { syncRouter } from "./sync";
import { versionsRouter } from "./versions";
import { commentsRouter } from "./comments";
import { typeMetadataRouter } from "./type-metadata";
import { workspacesRouter } from "./workspaces";
import { webhooksRouter } from "./webhooks";

const router = api.router({
  assets: assetsRouter,
  assistant: assistantRouter,
  auth: authRouter,
  instance: instanceRouter,
  entries: entriesRouter,
  trash: trashRouter,
  extensions: extensionsRouter,
  groups: groupsRouter,
  collections: collectionsRouter,
  content: contentRouter,
  billing: billingRouter,
  keys: keysRouter,
  webhooks: webhooksRouter,
  roles: rolesRouter,
  search: searchRouter,
  schemas: schemasRouter,
  schemaMigrations: schemaMigrationsRouter,
  schemaVersions: schemaVersionsRouter,
  memberships: membershipsRouter,
  notifications: notificationsRouter,
  publishing: publishingRouter,
  workspaces: workspacesRouter,
  versions: versionsRouter,
  comments: commentsRouter,
  shares: sharesRouter,
  typeMetadata: typeMetadataRouter,
  sync: syncRouter
});

export { router };
