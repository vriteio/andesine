/* eslint-disable max-lines */
// Generated from openapi.json. Do not edit.
import type { OperationInput, OperationOutput, OperationError } from "../operation";

export type {
  Answer,
  AnswerEvent,
  AnswerHistoryMessage,
  AnswerSource,
  Asset,
  AssetAnalysis,
  AssetAnalysisStatus,
  AssetConflictErrorData,
  AssetFile,
  AssetFileFormat,
  AssetSearchResult,
  AssetStatus,
  AssetStorageErrorData,
  AssetUploadRegistration,
  AssetValidationErrorData,
  AssetVariant,
  BaseRole,
  BooleanPropertyFilter,
  ChannelContent,
  ChannelContentCollection,
  ChannelContentEntry,
  ChannelContentStatus,
  Collection,
  CollectionSchema,
  Comment,
  CommentThread,
  ComparisonOperator,
  ContentMark,
  ContentMarkInput,
  ContentNameConflictErrorData,
  ContentNode,
  ContentNodeInput,
  ContentSchemaInvalidErrorData,
  ContentSchemaIssue,
  ContentSchemaMetadata,
  ContentSchemaMismatchErrorData,
  DatePropertyFilter,
  EffectiveCollectionSchema,
  Entry,
  EntryFragment,
  EntryProperty,
  EntryPropertyKind,
  EntryPropertyValue,
  EntryPublication,
  EntryPublicationChannel,
  EntrySummary,
  EntryVersion,
  EntryVersionSummary,
  ErrorData,
  ForbiddenErrorData,
  Identity,
  InstanceInfo,
  Invite,
  InviteDeliveryResult,
  InvitePendingErrorData,
  InviteStatus,
  LocalCollectionSchema,
  Membership,
  MembershipExistsErrorData,
  MembershipInviteResult,
  NumberPropertyFilter,
  Pagination,
  Permission,
  PropertyFilter,
  PublishEntryTarget,
  PublishedAnswer,
  PublishedAnswerEvent,
  PublishedAnswerSource,
  PublishedAsset,
  PublishedCollection,
  PublishedCollectionSummary,
  PublishedContent,
  PublishedEntriesResult,
  PublishedEntry,
  PublishedEntryContent,
  PublishedEntrySummary,
  PublishedSearchResult,
  PublishedTree,
  PublishedVersion,
  PublishingChannel,
  PublishingChannelCode,
  PublishingChannelListItem,
  PublishingSnapshotErrorData,
  RateLimitErrorData,
  ResolvedSchemaDefinition,
  ResolvedSchemaField,
  RevertPublishingChangesResult,
  Role,
  SchemaApplicationResult,
  SchemaBlockType,
  SchemaDefinition,
  SchemaDraftDefinition,
  SchemaField,
  SchemaFieldKeyConflictErrorData,
  SchemaFieldSource,
  SchemaFragment,
  SchemaMigration,
  SchemaMigrationContentLossEntry,
  SchemaMigrationErrorData,
  SchemaMigrationStatus,
  SchemaProperty,
  SchemaPropertyValue,
  SchemaRevision,
  SchemaVersion,
  SchemaVersionSummary,
  SearchPropertyValue,
  SearchResult,
  SearchResults,
  TextPropertyFilter,
  TypeMetadata,
  TypeMetadataCollection,
  TypeMetadataEntry,
  TypeMetadataTree,
  UnpublishedEntriesResult,
  UserProfile,
  ValidationErrorData,
  ValidationIssue,
  VersionReason,
  WebhookAttempt,
  WebhookDelivery,
  WebhookEndpoint,
  WebhookEvent,
  WebhookEventName,
  WebhookRun,
  WorkspaceListItem
} from "./schema";

export type AssetsGetError = OperationError<"assets.get">;
export type AssetsGetInput = OperationInput<"assets.get">;
export type AssetsGetOutput = OperationOutput<"assets.get">;
export type AssetsImportURLError = OperationError<"assets.importURL">;
export type AssetsImportURLInput = OperationInput<"assets.importURL">;
export type AssetsImportURLOutput = OperationOutput<"assets.importURL">;
export type AssetsListForEntryError = OperationError<"assets.listForEntry">;
export type AssetsListForEntryInput = OperationInput<"assets.listForEntry">;
export type AssetsListForEntryOutput = OperationOutput<"assets.listForEntry">;
export type AssetsRegisterError = OperationError<"assets.register">;
export type AssetsRegisterInput = OperationInput<"assets.register">;
export type AssetsRegisterOutput = OperationOutput<"assets.register">;
export type AssetsSearchError = OperationError<"assets.search">;
export type AssetsSearchInput = OperationInput<"assets.search">;
export type AssetsSearchOutput = OperationOutput<"assets.search">;
export type AssetsUploadError = OperationError<"assets.upload">;
export type AssetsUploadInput = OperationInput<"assets.upload">;
export type AssetsUploadOutput = OperationOutput<"assets.upload">;
export type AuthGetIdentityError = OperationError<"auth.getIdentity">;
export type AuthGetIdentityInput = OperationInput<"auth.getIdentity">;
export type AuthGetIdentityOutput = OperationOutput<"auth.getIdentity">;
export type CollectionsBulkDeleteError = OperationError<"collections.bulkDelete">;
export type CollectionsBulkDeleteInput = OperationInput<"collections.bulkDelete">;
export type CollectionsBulkDeleteOutput = OperationOutput<"collections.bulkDelete">;
export type CollectionsCreateError = OperationError<"collections.create">;
export type CollectionsCreateInput = OperationInput<"collections.create">;
export type CollectionsCreateOutput = OperationOutput<"collections.create">;
export type CollectionsDeleteError = OperationError<"collections.delete">;
export type CollectionsDeleteInput = OperationInput<"collections.delete">;
export type CollectionsDeleteOutput = OperationOutput<"collections.delete">;
export type CollectionsGetError = OperationError<"collections.get">;
export type CollectionsGetInput = OperationInput<"collections.get">;
export type CollectionsGetOutput = OperationOutput<"collections.get">;
export type CollectionsListError = OperationError<"collections.list">;
export type CollectionsListInput = OperationInput<"collections.list">;
export type CollectionsListOutput = OperationOutput<"collections.list">;
export type CollectionsMoveError = OperationError<"collections.move">;
export type CollectionsMoveInput = OperationInput<"collections.move">;
export type CollectionsMoveOutput = OperationOutput<"collections.move">;
export type CollectionsUpdateError = OperationError<"collections.update">;
export type CollectionsUpdateInput = OperationInput<"collections.update">;
export type CollectionsUpdateOutput = OperationOutput<"collections.update">;
export type CommentsApplyError = OperationError<"comments.apply">;
export type CommentsApplyInput = OperationInput<"comments.apply">;
export type CommentsApplyOutput = OperationOutput<"comments.apply">;
export type CommentsCreateThreadError = OperationError<"comments.createThread">;
export type CommentsCreateThreadInput = OperationInput<"comments.createThread">;
export type CommentsCreateThreadOutput = OperationOutput<"comments.createThread">;
export type CommentsDeleteError = OperationError<"comments.delete">;
export type CommentsDeleteInput = OperationInput<"comments.delete">;
export type CommentsDeleteOutput = OperationOutput<"comments.delete">;
export type CommentsListError = OperationError<"comments.list">;
export type CommentsListInput = OperationInput<"comments.list">;
export type CommentsListOutput = OperationOutput<"comments.list">;
export type CommentsReplyError = OperationError<"comments.reply">;
export type CommentsReplyInput = OperationInput<"comments.reply">;
export type CommentsReplyOutput = OperationOutput<"comments.reply">;
export type CommentsResolveError = OperationError<"comments.resolve">;
export type CommentsResolveInput = OperationInput<"comments.resolve">;
export type CommentsResolveOutput = OperationOutput<"comments.resolve">;
export type CommentsSetAppliedError = OperationError<"comments.setApplied">;
export type CommentsSetAppliedInput = OperationInput<"comments.setApplied">;
export type CommentsSetAppliedOutput = OperationOutput<"comments.setApplied">;
export type CommentsSuggestError = OperationError<"comments.suggest">;
export type CommentsSuggestInput = OperationInput<"comments.suggest">;
export type CommentsSuggestOutput = OperationOutput<"comments.suggest">;
export type CommentsUpdateError = OperationError<"comments.update">;
export type CommentsUpdateInput = OperationInput<"comments.update">;
export type CommentsUpdateOutput = OperationOutput<"comments.update">;
export type CommentsUpdateSuggestionError = OperationError<"comments.updateSuggestion">;
export type CommentsUpdateSuggestionInput = OperationInput<"comments.updateSuggestion">;
export type CommentsUpdateSuggestionOutput = OperationOutput<"comments.updateSuggestion">;
export type ContentGetAssetError = OperationError<"content.getAsset">;
export type ContentGetAssetInput = OperationInput<"content.getAsset">;
export type ContentGetAssetOutput = OperationOutput<"content.getAsset">;
export type ContentGetError = OperationError<"content.get">;
export type ContentGetInput = OperationInput<"content.get">;
export type ContentGetOutput = OperationOutput<"content.get">;
export type ContentGetSchemaError = OperationError<"content.getSchema">;
export type ContentGetSchemaInput = OperationInput<"content.getSchema">;
export type ContentGetSchemaOutput = OperationOutput<"content.getSchema">;
export type ContentGetTreeError = OperationError<"content.getTree">;
export type ContentGetTreeInput = OperationInput<"content.getTree">;
export type ContentGetTreeOutput = OperationOutput<"content.getTree">;
export type ContentListCollectionsError = OperationError<"content.listCollections">;
export type ContentListCollectionsInput = OperationInput<"content.listCollections">;
export type ContentListCollectionsOutput = OperationOutput<"content.listCollections">;
export type ContentListEntriesError = OperationError<"content.listEntries">;
export type ContentListEntriesInput = OperationInput<"content.listEntries">;
export type ContentListEntriesOutput = OperationOutput<"content.listEntries">;
export type EntriesBulkDeleteError = OperationError<"entries.bulkDelete">;
export type EntriesBulkDeleteInput = OperationInput<"entries.bulkDelete">;
export type EntriesBulkDeleteOutput = OperationOutput<"entries.bulkDelete">;
export type EntriesBulkMoveError = OperationError<"entries.bulkMove">;
export type EntriesBulkMoveInput = OperationInput<"entries.bulkMove">;
export type EntriesBulkMoveOutput = OperationOutput<"entries.bulkMove">;
export type EntriesBulkUpdateError = OperationError<"entries.bulkUpdate">;
export type EntriesBulkUpdateInput = OperationInput<"entries.bulkUpdate">;
export type EntriesBulkUpdateOutput = OperationOutput<"entries.bulkUpdate">;
export type EntriesCreateError = OperationError<"entries.create">;
export type EntriesCreateInput = OperationInput<"entries.create">;
export type EntriesCreateOutput = OperationOutput<"entries.create">;
export type EntriesDeleteError = OperationError<"entries.delete">;
export type EntriesDeleteInput = OperationInput<"entries.delete">;
export type EntriesDeleteOutput = OperationOutput<"entries.delete">;
export type EntriesGetError = OperationError<"entries.get">;
export type EntriesGetInput = OperationInput<"entries.get">;
export type EntriesGetOutput = OperationOutput<"entries.get">;
export type EntriesListError = OperationError<"entries.list">;
export type EntriesListInput = OperationInput<"entries.list">;
export type EntriesListOutput = OperationOutput<"entries.list">;
export type EntriesMoveError = OperationError<"entries.move">;
export type EntriesMoveInput = OperationInput<"entries.move">;
export type EntriesMoveOutput = OperationOutput<"entries.move">;
export type EntriesUpdateError = OperationError<"entries.update">;
export type EntriesUpdateInput = OperationInput<"entries.update">;
export type EntriesUpdateOutput = OperationOutput<"entries.update">;
export type ExtensionsCreateSelfPublishableKeyError =
  OperationError<"extensions.createSelfPublishableKey">;
export type ExtensionsCreateSelfPublishableKeyInput =
  OperationInput<"extensions.createSelfPublishableKey">;
export type ExtensionsCreateSelfPublishableKeyOutput =
  OperationOutput<"extensions.createSelfPublishableKey">;
export type ExtensionsDeleteSelfPublishableKeyError =
  OperationError<"extensions.deleteSelfPublishableKey">;
export type ExtensionsDeleteSelfPublishableKeyInput =
  OperationInput<"extensions.deleteSelfPublishableKey">;
export type ExtensionsDeleteSelfPublishableKeyOutput =
  OperationOutput<"extensions.deleteSelfPublishableKey">;
export type ExtensionsDeleteSelfStorageEntryError =
  OperationError<"extensions.deleteSelfStorageEntry">;
export type ExtensionsDeleteSelfStorageEntryInput =
  OperationInput<"extensions.deleteSelfStorageEntry">;
export type ExtensionsDeleteSelfStorageEntryOutput =
  OperationOutput<"extensions.deleteSelfStorageEntry">;
export type ExtensionsGetSelfConfigurationError = OperationError<"extensions.getSelfConfiguration">;
export type ExtensionsGetSelfConfigurationInput = OperationInput<"extensions.getSelfConfiguration">;
export type ExtensionsGetSelfConfigurationOutput =
  OperationOutput<"extensions.getSelfConfiguration">;
export type ExtensionsGetSelfDeliveryError = OperationError<"extensions.getSelfDelivery">;
export type ExtensionsGetSelfDeliveryInput = OperationInput<"extensions.getSelfDelivery">;
export type ExtensionsGetSelfDeliveryOutput = OperationOutput<"extensions.getSelfDelivery">;
export type ExtensionsGetSelfError = OperationError<"extensions.getSelf">;
export type ExtensionsGetSelfInput = OperationInput<"extensions.getSelf">;
export type ExtensionsGetSelfOutput = OperationOutput<"extensions.getSelf">;
export type ExtensionsGetSelfStorageEntryError = OperationError<"extensions.getSelfStorageEntry">;
export type ExtensionsGetSelfStorageEntryInput = OperationInput<"extensions.getSelfStorageEntry">;
export type ExtensionsGetSelfStorageEntryOutput = OperationOutput<"extensions.getSelfStorageEntry">;
export type ExtensionsListElementsError = OperationError<"extensions.listElements">;
export type ExtensionsListElementsInput = OperationInput<"extensions.listElements">;
export type ExtensionsListElementsOutput = OperationOutput<"extensions.listElements">;
export type ExtensionsListInstallationsError = OperationError<"extensions.listInstallations">;
export type ExtensionsListInstallationsInput = OperationInput<"extensions.listInstallations">;
export type ExtensionsListInstallationsOutput = OperationOutput<"extensions.listInstallations">;
export type ExtensionsListSelfPublishableKeysError =
  OperationError<"extensions.listSelfPublishableKeys">;
export type ExtensionsListSelfPublishableKeysInput =
  OperationInput<"extensions.listSelfPublishableKeys">;
export type ExtensionsListSelfPublishableKeysOutput =
  OperationOutput<"extensions.listSelfPublishableKeys">;
export type ExtensionsListSelfStorageEntriesError =
  OperationError<"extensions.listSelfStorageEntries">;
export type ExtensionsListSelfStorageEntriesInput =
  OperationInput<"extensions.listSelfStorageEntries">;
export type ExtensionsListSelfStorageEntriesOutput =
  OperationOutput<"extensions.listSelfStorageEntries">;
export type ExtensionsListViewsError = OperationError<"extensions.listViews">;
export type ExtensionsListViewsInput = OperationInput<"extensions.listViews">;
export type ExtensionsListViewsOutput = OperationOutput<"extensions.listViews">;
export type ExtensionsSetSelfStorageEntryError = OperationError<"extensions.setSelfStorageEntry">;
export type ExtensionsSetSelfStorageEntryInput = OperationInput<"extensions.setSelfStorageEntry">;
export type ExtensionsSetSelfStorageEntryOutput = OperationOutput<"extensions.setSelfStorageEntry">;
export type ExtensionsUpdateSelfPublishableKeyError =
  OperationError<"extensions.updateSelfPublishableKey">;
export type ExtensionsUpdateSelfPublishableKeyInput =
  OperationInput<"extensions.updateSelfPublishableKey">;
export type ExtensionsUpdateSelfPublishableKeyOutput =
  OperationOutput<"extensions.updateSelfPublishableKey">;
export type ExtensionsVerifySessionError = OperationError<"extensions.verifySession">;
export type ExtensionsVerifySessionInput = OperationInput<"extensions.verifySession">;
export type ExtensionsVerifySessionOutput = OperationOutput<"extensions.verifySession">;
export type InstanceGetError = OperationError<"instance.get">;
export type InstanceGetInput = OperationInput<"instance.get">;
export type InstanceGetOutput = OperationOutput<"instance.get">;
export type MembershipsInviteError = OperationError<"memberships.invite">;
export type MembershipsInviteInput = OperationInput<"memberships.invite">;
export type MembershipsInviteOutput = OperationOutput<"memberships.invite">;
export type MembershipsListAccessError = OperationError<"memberships.listAccess">;
export type MembershipsListAccessInput = OperationInput<"memberships.listAccess">;
export type MembershipsListAccessOutput = OperationOutput<"memberships.listAccess">;
export type MembershipsListError = OperationError<"memberships.list">;
export type MembershipsListInput = OperationInput<"memberships.list">;
export type MembershipsListInvitesError = OperationError<"memberships.listInvites">;
export type MembershipsListInvitesInput = OperationInput<"memberships.listInvites">;
export type MembershipsListInvitesOutput = OperationOutput<"memberships.listInvites">;
export type MembershipsListOutput = OperationOutput<"memberships.list">;
export type MembershipsRemoveError = OperationError<"memberships.remove">;
export type MembershipsRemoveInput = OperationInput<"memberships.remove">;
export type MembershipsRemoveOutput = OperationOutput<"memberships.remove">;
export type MembershipsResendInviteError = OperationError<"memberships.resendInvite">;
export type MembershipsResendInviteInput = OperationInput<"memberships.resendInvite">;
export type MembershipsResendInviteOutput = OperationOutput<"memberships.resendInvite">;
export type MembershipsRevokeInviteError = OperationError<"memberships.revokeInvite">;
export type MembershipsRevokeInviteInput = OperationInput<"memberships.revokeInvite">;
export type MembershipsRevokeInviteOutput = OperationOutput<"memberships.revokeInvite">;
export type MembershipsSetAccessError = OperationError<"memberships.setAccess">;
export type MembershipsSetAccessInput = OperationInput<"memberships.setAccess">;
export type MembershipsSetAccessOutput = OperationOutput<"memberships.setAccess">;
export type MembershipsUpdateError = OperationError<"memberships.update">;
export type MembershipsUpdateInput = OperationInput<"memberships.update">;
export type MembershipsUpdateOutput = OperationOutput<"memberships.update">;
export type NotificationsListError = OperationError<"notifications.list">;
export type NotificationsListInput = OperationInput<"notifications.list">;
export type NotificationsListOutput = OperationOutput<"notifications.list">;
export type NotificationsMarkReadError = OperationError<"notifications.markRead">;
export type NotificationsMarkReadInput = OperationInput<"notifications.markRead">;
export type NotificationsMarkReadOutput = OperationOutput<"notifications.markRead">;
export type PublishingBulkPublishCollectionsError =
  OperationError<"publishing.bulkPublishCollections">;
export type PublishingBulkPublishCollectionsInput =
  OperationInput<"publishing.bulkPublishCollections">;
export type PublishingBulkPublishCollectionsOutput =
  OperationOutput<"publishing.bulkPublishCollections">;
export type PublishingBulkPublishEntriesError = OperationError<"publishing.bulkPublishEntries">;
export type PublishingBulkPublishEntriesInput = OperationInput<"publishing.bulkPublishEntries">;
export type PublishingBulkPublishEntriesOutput = OperationOutput<"publishing.bulkPublishEntries">;
export type PublishingBulkSetCollectionsError = OperationError<"publishing.bulkSetCollections">;
export type PublishingBulkSetCollectionsInput = OperationInput<"publishing.bulkSetCollections">;
export type PublishingBulkSetCollectionsOutput = OperationOutput<"publishing.bulkSetCollections">;
export type PublishingBulkUnpublishCollectionsError =
  OperationError<"publishing.bulkUnpublishCollections">;
export type PublishingBulkUnpublishCollectionsInput =
  OperationInput<"publishing.bulkUnpublishCollections">;
export type PublishingBulkUnpublishCollectionsOutput =
  OperationOutput<"publishing.bulkUnpublishCollections">;
export type PublishingBulkUnpublishEntriesError = OperationError<"publishing.bulkUnpublishEntries">;
export type PublishingBulkUnpublishEntriesInput = OperationInput<"publishing.bulkUnpublishEntries">;
export type PublishingBulkUnpublishEntriesOutput =
  OperationOutput<"publishing.bulkUnpublishEntries">;
export type PublishingCreateChannelError = OperationError<"publishing.createChannel">;
export type PublishingCreateChannelInput = OperationInput<"publishing.createChannel">;
export type PublishingCreateChannelOutput = OperationOutput<"publishing.createChannel">;
export type PublishingDeleteChannelError = OperationError<"publishing.deleteChannel">;
export type PublishingDeleteChannelInput = OperationInput<"publishing.deleteChannel">;
export type PublishingDeleteChannelOutput = OperationOutput<"publishing.deleteChannel">;
export type PublishingGetChannelContentError = OperationError<"publishing.getChannelContent">;
export type PublishingGetChannelContentInput = OperationInput<"publishing.getChannelContent">;
export type PublishingGetChannelContentOutput = OperationOutput<"publishing.getChannelContent">;
export type PublishingGetEntryVersionError = OperationError<"publishing.getEntryVersion">;
export type PublishingGetEntryVersionInput = OperationInput<"publishing.getEntryVersion">;
export type PublishingGetEntryVersionOutput = OperationOutput<"publishing.getEntryVersion">;
export type PublishingListChannelsError = OperationError<"publishing.listChannels">;
export type PublishingListChannelsInput = OperationInput<"publishing.listChannels">;
export type PublishingListChannelsOutput = OperationOutput<"publishing.listChannels">;
export type PublishingListEntryPublicationsError =
  OperationError<"publishing.listEntryPublications">;
export type PublishingListEntryPublicationsInput =
  OperationInput<"publishing.listEntryPublications">;
export type PublishingListEntryPublicationsOutput =
  OperationOutput<"publishing.listEntryPublications">;
export type PublishingPublishCollectionError = OperationError<"publishing.publishCollection">;
export type PublishingPublishCollectionInput = OperationInput<"publishing.publishCollection">;
export type PublishingPublishCollectionOutput = OperationOutput<"publishing.publishCollection">;
export type PublishingPublishEntryError = OperationError<"publishing.publishEntry">;
export type PublishingPublishEntryInput = OperationInput<"publishing.publishEntry">;
export type PublishingPublishEntryOutput = OperationOutput<"publishing.publishEntry">;
export type PublishingRevertChangesError = OperationError<"publishing.revertChanges">;
export type PublishingRevertChangesInput = OperationInput<"publishing.revertChanges">;
export type PublishingRevertChangesOutput = OperationOutput<"publishing.revertChanges">;
export type PublishingSetCollectionError = OperationError<"publishing.setCollection">;
export type PublishingSetCollectionInput = OperationInput<"publishing.setCollection">;
export type PublishingSetCollectionOutput = OperationOutput<"publishing.setCollection">;
export type PublishingUnpublishCollectionError = OperationError<"publishing.unpublishCollection">;
export type PublishingUnpublishCollectionInput = OperationInput<"publishing.unpublishCollection">;
export type PublishingUnpublishCollectionOutput = OperationOutput<"publishing.unpublishCollection">;
export type PublishingUnpublishEntryError = OperationError<"publishing.unpublishEntry">;
export type PublishingUnpublishEntryInput = OperationInput<"publishing.unpublishEntry">;
export type PublishingUnpublishEntryOutput = OperationOutput<"publishing.unpublishEntry">;
export type PublishingUpdateChannelError = OperationError<"publishing.updateChannel">;
export type PublishingUpdateChannelInput = OperationInput<"publishing.updateChannel">;
export type PublishingUpdateChannelOutput = OperationOutput<"publishing.updateChannel">;
export type RolesCreateError = OperationError<"roles.create">;
export type RolesCreateInput = OperationInput<"roles.create">;
export type RolesCreateOutput = OperationOutput<"roles.create">;
export type RolesDeleteError = OperationError<"roles.delete">;
export type RolesDeleteInput = OperationInput<"roles.delete">;
export type RolesDeleteOutput = OperationOutput<"roles.delete">;
export type RolesListError = OperationError<"roles.list">;
export type RolesListInput = OperationInput<"roles.list">;
export type RolesListOutput = OperationOutput<"roles.list">;
export type RolesUpdateError = OperationError<"roles.update">;
export type RolesUpdateInput = OperationInput<"roles.update">;
export type RolesUpdateOutput = OperationOutput<"roles.update">;
export type SchemaMigrationsGetActiveError = OperationError<"schemaMigrations.getActive">;
export type SchemaMigrationsGetActiveInput = OperationInput<"schemaMigrations.getActive">;
export type SchemaMigrationsGetActiveOutput = OperationOutput<"schemaMigrations.getActive">;
export type SchemaMigrationsGetError = OperationError<"schemaMigrations.get">;
export type SchemaMigrationsGetInput = OperationInput<"schemaMigrations.get">;
export type SchemaMigrationsGetOutput = OperationOutput<"schemaMigrations.get">;
export type SchemaMigrationsListContentLossEntriesError =
  OperationError<"schemaMigrations.listContentLossEntries">;
export type SchemaMigrationsListContentLossEntriesInput =
  OperationInput<"schemaMigrations.listContentLossEntries">;
export type SchemaMigrationsListContentLossEntriesOutput =
  OperationOutput<"schemaMigrations.listContentLossEntries">;
export type SchemaVersionsGetError = OperationError<"schemaVersions.get">;
export type SchemaVersionsGetInput = OperationInput<"schemaVersions.get">;
export type SchemaVersionsGetOutput = OperationOutput<"schemaVersions.get">;
export type SchemaVersionsListError = OperationError<"schemaVersions.list">;
export type SchemaVersionsListInput = OperationInput<"schemaVersions.list">;
export type SchemaVersionsListOutput = OperationOutput<"schemaVersions.list">;
export type SchemaVersionsRevertError = OperationError<"schemaVersions.revert">;
export type SchemaVersionsRevertInput = OperationInput<"schemaVersions.revert">;
export type SchemaVersionsRevertOutput = OperationOutput<"schemaVersions.revert">;
export type SchemaVersionsUpdateError = OperationError<"schemaVersions.update">;
export type SchemaVersionsUpdateInput = OperationInput<"schemaVersions.update">;
export type SchemaVersionsUpdateOutput = OperationOutput<"schemaVersions.update">;
export type SchemasApplyError = OperationError<"schemas.apply">;
export type SchemasApplyInput = OperationInput<"schemas.apply">;
export type SchemasApplyOutput = OperationOutput<"schemas.apply">;
export type SchemasCreateError = OperationError<"schemas.create">;
export type SchemasCreateInput = OperationInput<"schemas.create">;
export type SchemasCreateOutput = OperationOutput<"schemas.create">;
export type SchemasDeleteError = OperationError<"schemas.delete">;
export type SchemasDeleteInput = OperationInput<"schemas.delete">;
export type SchemasDeleteOutput = OperationOutput<"schemas.delete">;
export type SchemasGetError = OperationError<"schemas.get">;
export type SchemasGetInput = OperationInput<"schemas.get">;
export type SchemasGetOutput = OperationOutput<"schemas.get">;
export type SchemasGetRevisionError = OperationError<"schemas.getRevision">;
export type SchemasGetRevisionInput = OperationInput<"schemas.getRevision">;
export type SchemasGetRevisionOutput = OperationOutput<"schemas.getRevision">;
export type SchemasUpdateDraftError = OperationError<"schemas.updateDraft">;
export type SchemasUpdateDraftInput = OperationInput<"schemas.updateDraft">;
export type SchemasUpdateDraftOutput = OperationOutput<"schemas.updateDraft">;
export type SearchAskCurrentError = OperationError<"search.askCurrent">;
export type SearchAskCurrentInput = OperationInput<"search.askCurrent">;
export type SearchAskCurrentOutput = OperationOutput<"search.askCurrent">;
export type SearchAskCurrentStreamError = OperationError<"search.askCurrentStream">;
export type SearchAskCurrentStreamInput = OperationInput<"search.askCurrentStream">;
export type SearchAskCurrentStreamOutput = OperationOutput<"search.askCurrentStream">;
export type SearchAskPublishedError = OperationError<"search.askPublished">;
export type SearchAskPublishedInput = OperationInput<"search.askPublished">;
export type SearchAskPublishedOutput = OperationOutput<"search.askPublished">;
export type SearchAskPublishedStreamError = OperationError<"search.askPublishedStream">;
export type SearchAskPublishedStreamInput = OperationInput<"search.askPublishedStream">;
export type SearchAskPublishedStreamOutput = OperationOutput<"search.askPublishedStream">;
export type SearchCurrentError = OperationError<"search.current">;
export type SearchCurrentInput = OperationInput<"search.current">;
export type SearchCurrentOutput = OperationOutput<"search.current">;
export type SearchPublishedError = OperationError<"search.published">;
export type SearchPublishedInput = OperationInput<"search.published">;
export type SearchPublishedOutput = OperationOutput<"search.published">;
export type SharesCreateLinkError = OperationError<"shares.createLink">;
export type SharesCreateLinkInput = OperationInput<"shares.createLink">;
export type SharesCreateLinkOutput = OperationOutput<"shares.createLink">;
export type SharesDeleteManyError = OperationError<"shares.deleteMany">;
export type SharesDeleteManyInput = OperationInput<"shares.deleteMany">;
export type SharesDeleteManyOutput = OperationOutput<"shares.deleteMany">;
export type SharesInviteError = OperationError<"shares.invite">;
export type SharesInviteInput = OperationInput<"shares.invite">;
export type SharesInviteOutput = OperationOutput<"shares.invite">;
export type SharesListEntriesError = OperationError<"shares.listEntries">;
export type SharesListEntriesInput = OperationInput<"shares.listEntries">;
export type SharesListEntriesOutput = OperationOutput<"shares.listEntries">;
export type SharesListError = OperationError<"shares.list">;
export type SharesListInput = OperationInput<"shares.list">;
export type SharesListOutput = OperationOutput<"shares.list">;
export type SharesListVisitorsError = OperationError<"shares.listVisitors">;
export type SharesListVisitorsInput = OperationInput<"shares.listVisitors">;
export type SharesListVisitorsOutput = OperationOutput<"shares.listVisitors">;
export type SharesUpdateError = OperationError<"shares.update">;
export type SharesUpdateInput = OperationInput<"shares.update">;
export type SharesUpdateOutput = OperationOutput<"shares.update">;
export type TrashDeleteError = OperationError<"trash.delete">;
export type TrashDeleteInput = OperationInput<"trash.delete">;
export type TrashDeleteOutput = OperationOutput<"trash.delete">;
export type TrashGetEntryError = OperationError<"trash.getEntry">;
export type TrashGetEntryInput = OperationInput<"trash.getEntry">;
export type TrashGetEntryOutput = OperationOutput<"trash.getEntry">;
export type TrashListError = OperationError<"trash.list">;
export type TrashListInput = OperationInput<"trash.list">;
export type TrashListOutput = OperationOutput<"trash.list">;
export type TrashRestoreError = OperationError<"trash.restore">;
export type TrashRestoreInput = OperationInput<"trash.restore">;
export type TrashRestoreOutput = OperationOutput<"trash.restore">;
export type TypeMetadataGetCurrentError = OperationError<"typeMetadata.getCurrent">;
export type TypeMetadataGetCurrentInput = OperationInput<"typeMetadata.getCurrent">;
export type TypeMetadataGetCurrentOutput = OperationOutput<"typeMetadata.getCurrent">;
export type TypeMetadataGetPublishedError = OperationError<"typeMetadata.getPublished">;
export type TypeMetadataGetPublishedInput = OperationInput<"typeMetadata.getPublished">;
export type TypeMetadataGetPublishedOutput = OperationOutput<"typeMetadata.getPublished">;
export type VersionsCreateError = OperationError<"versions.create">;
export type VersionsCreateInput = OperationInput<"versions.create">;
export type VersionsCreateOutput = OperationOutput<"versions.create">;
export type VersionsGetError = OperationError<"versions.get">;
export type VersionsGetInput = OperationInput<"versions.get">;
export type VersionsGetOutput = OperationOutput<"versions.get">;
export type VersionsListError = OperationError<"versions.list">;
export type VersionsListInput = OperationInput<"versions.list">;
export type VersionsListOutput = OperationOutput<"versions.list">;
export type VersionsRevertError = OperationError<"versions.revert">;
export type VersionsRevertInput = OperationInput<"versions.revert">;
export type VersionsRevertOutput = OperationOutput<"versions.revert">;
export type VersionsUpdateError = OperationError<"versions.update">;
export type VersionsUpdateInput = OperationInput<"versions.update">;
export type VersionsUpdateOutput = OperationOutput<"versions.update">;
export type WebhooksBulkDeleteError = OperationError<"webhooks.bulkDelete">;
export type WebhooksBulkDeleteInput = OperationInput<"webhooks.bulkDelete">;
export type WebhooksBulkDeleteOutput = OperationOutput<"webhooks.bulkDelete">;
export type WebhooksBulkRedeliverError = OperationError<"webhooks.bulkRedeliver">;
export type WebhooksBulkRedeliverInput = OperationInput<"webhooks.bulkRedeliver">;
export type WebhooksBulkRedeliverOutput = OperationOutput<"webhooks.bulkRedeliver">;
export type WebhooksBulkSetEnabledError = OperationError<"webhooks.bulkSetEnabled">;
export type WebhooksBulkSetEnabledInput = OperationInput<"webhooks.bulkSetEnabled">;
export type WebhooksBulkSetEnabledOutput = OperationOutput<"webhooks.bulkSetEnabled">;
export type WebhooksCreateError = OperationError<"webhooks.create">;
export type WebhooksCreateInput = OperationInput<"webhooks.create">;
export type WebhooksCreateOutput = OperationOutput<"webhooks.create">;
export type WebhooksDeleteError = OperationError<"webhooks.delete">;
export type WebhooksDeleteInput = OperationInput<"webhooks.delete">;
export type WebhooksDeleteOutput = OperationOutput<"webhooks.delete">;
export type WebhooksGetDeliveryError = OperationError<"webhooks.getDelivery">;
export type WebhooksGetDeliveryInput = OperationInput<"webhooks.getDelivery">;
export type WebhooksGetDeliveryOutput = OperationOutput<"webhooks.getDelivery">;
export type WebhooksGetError = OperationError<"webhooks.get">;
export type WebhooksGetInput = OperationInput<"webhooks.get">;
export type WebhooksGetOutput = OperationOutput<"webhooks.get">;
export type WebhooksListAttemptsError = OperationError<"webhooks.listAttempts">;
export type WebhooksListAttemptsInput = OperationInput<"webhooks.listAttempts">;
export type WebhooksListAttemptsOutput = OperationOutput<"webhooks.listAttempts">;
export type WebhooksListDeliveriesError = OperationError<"webhooks.listDeliveries">;
export type WebhooksListDeliveriesInput = OperationInput<"webhooks.listDeliveries">;
export type WebhooksListDeliveriesOutput = OperationOutput<"webhooks.listDeliveries">;
export type WebhooksListError = OperationError<"webhooks.list">;
export type WebhooksListInput = OperationInput<"webhooks.list">;
export type WebhooksListOutput = OperationOutput<"webhooks.list">;
export type WebhooksListRunsError = OperationError<"webhooks.listRuns">;
export type WebhooksListRunsInput = OperationInput<"webhooks.listRuns">;
export type WebhooksListRunsOutput = OperationOutput<"webhooks.listRuns">;
export type WebhooksRedeliverError = OperationError<"webhooks.redeliver">;
export type WebhooksRedeliverInput = OperationInput<"webhooks.redeliver">;
export type WebhooksRedeliverOutput = OperationOutput<"webhooks.redeliver">;
export type WebhooksRotateSecretError = OperationError<"webhooks.rotateSecret">;
export type WebhooksRotateSecretInput = OperationInput<"webhooks.rotateSecret">;
export type WebhooksRotateSecretOutput = OperationOutput<"webhooks.rotateSecret">;
export type WebhooksSendTestError = OperationError<"webhooks.sendTest">;
export type WebhooksSendTestInput = OperationInput<"webhooks.sendTest">;
export type WebhooksSendTestOutput = OperationOutput<"webhooks.sendTest">;
export type WebhooksUpdateError = OperationError<"webhooks.update">;
export type WebhooksUpdateInput = OperationInput<"webhooks.update">;
export type WebhooksUpdateOutput = OperationOutput<"webhooks.update">;
export type WorkspacesListError = OperationError<"workspaces.list">;
export type WorkspacesListInput = OperationInput<"workspaces.list">;
export type WorkspacesListOutput = OperationOutput<"workspaces.list">;
