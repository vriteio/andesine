/* eslint-disable max-lines */
// Generated from openapi.json. Do not edit.
import { operation, type Operation, type Requester } from "../operation";
import type { WorkspaceTypeMap } from "../workspace";

interface APIResources<Workspace extends WorkspaceTypeMap = WorkspaceTypeMap> {
  assets: {
    /**
     * Search assets
     *
     * Finds workspace images by text or SHA-256 checksum. Semantic search defaults to true and uses 1 AI credit for a text query. Returns up to 50 results.
     *
     * Required API key permissions: read:entries, read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.assets.search({
     *   "query": "mountains",
     *   "limit": 10
     * });
     */
    search: Operation<"assets.search", Workspace>;
    /**
     * Import an image URL
     *
     * Downloads a remote image and starts processing it for the entry. With checkDuplicates, can return an existing image instead. Use assets.get to check processing status.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.assets.importURL({
     *   "assetID": "ast_example",
     *   "entryID": "ent_example",
     *   "url": "https://example.com/image.png",
     *   "checkDuplicates": true
     * });
     */
    importURL: Operation<"assets.importURL", Workspace>;
    /**
     * Register an image upload
     *
     * Reserves an image upload for an entry. Supply the byte count and lowercase SHA-256 checksum of the file. Call assets.upload before expiresAt, then use assets.get to check processing status.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.assets.register({
     *   "assetID": "ast_example",
     *   "entryID": "ent_example",
     *   "filename": "image.png",
     *   "byteSize": 1024,
     *   "checksum": "0000000000000000000000000000000000000000000000000000000000000000"
     * });
     */
    register: Operation<"assets.register", Workspace>;
    /**
     * Upload registered image bytes
     *
     * Uploads a file for a registered asset with multipart/form-data. The bytes must match the registered size and checksum. Processing continues after the upload; use assets.get to check status.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.assets.upload({
     *   "assetID": "ast_example",
     *   "file": new Blob([imageBytes], { type: "image/png" })
     * });
     */
    upload: Operation<"assets.upload", Workspace>;
    /**
     * Get asset status and details
     *
     * Returns image metadata, processing status, and available files. Supply entryID when checking access through an entry.
     *
     * @example
     * await client.assets.get({
     *   "assetID": "ast_example",
     *   "entryID": "ent_example"
     * });
     */
    get: Operation<"assets.get", Workspace>;
    /**
     * List the images of an entry
     *
     * Returns the display file URL of each ready image in the entry's content. Use assets.get for an image's details and other files.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.assets.listForEntry({
     *   "entryID": "ent_example",
     *   "urlExpiresIn": 3600
     * });
     */
    listForEntry: Operation<"assets.listForEntry", Workspace>;
  };
  auth: {
    /**
     * Get credential identity
     *
     * Returns the authenticated user for OAuth or browser credentials, or the key and workspace IDs and the permissions of an API key. Does not require a workspace selection and does not count toward API usage.
     */
    getIdentity: Operation<"auth.getIdentity", Workspace>;
  };
  instance: {
    /**
     * Get instance capabilities and limits
     *
     * Returns configured features and effective limits for the authenticated workspace. These values do not grant permissions or report live service health. No discovery request is made automatically by the SDK.
     *
     * @example
     * await client.instance.get({});
     */
    get: Operation<"instance.get", Workspace>;
  };
  entries: {
    /**
     * Create an entry
     *
     * Creates an entry and its initial document, in the collection given by collectionID, collectionPath, or collectionSlugPath (the top level by default). The name defaults to Untitled, or comes from the title of the supplied document or mdx. fields sets property values and fragment MDX by field name or key. path places the entry at a full name path and creates missing parent collections; a name already used there is a conflict. A repeated request with the same Idempotency-Key header returns the first result for 24 hours. Creation selects an available sibling name with a numeric suffix when needed. Names are trimmed and NFC-normalized. Derived URL slugs must be unique across sibling entries and collections, including case and punctuation variants. Names cannot contain a slash or equal a single dot or two dots. A collection schema sets the initial content without a document; a document must match it.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.create({
     *   "name": "Getting started",
     *   "collectionID": "coll_example"
     * });
     */
    create: Operation<"entries.create", Workspace>;
    /**
     * Delete entries
     *
     * Soft-deletes the selected entries and clears current-entry selections for affected members. An active schema migration can block this action.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.bulkDelete({
     *   "ids": [
     *     "ent_example"
     *   ]
     * });
     */
    bulkDelete: Operation<"entries.bulkDelete", Workspace>;
    /**
     * Delete an entry
     *
     * Soft-deletes the entry and clears current-entry selections for affected members. An active schema migration can block this action.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.delete({
     *   "id": "ent_example"
     * });
     */
    delete: Operation<"entries.delete", Workspace>;
    /**
     * Update an entry
     *
     * Renames the entry, replaces its content with document or mdx, or edits it with operations (with name, also renames). document and mdx need expectedHash, the hash of the content they replace (from entries.get); a different current hash returns CONTENT_HASH_MISMATCH. Operations anchor on block IDs, unique text, and field keys from entries.get with contentFormat blocks; expectedHash is optional for them, and a missing or ambiguous anchor returns CONTENT_OPERATION_INVALID. Only the changed blocks change, so live edits elsewhere are kept. Current content without a version is first saved as an auto version. version also saves the new content as a named version. Rejects names already used by a sibling entry or collection. expectedName applies the update only when the entry still has that name. An active schema migration can block this action. A repeated request with the same Idempotency-Key header returns the first result for 24 hours.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.update({
     *   "id": "ent_example",
     *   "name": "Installation"
     * });
     */
    update: Operation<"entries.update", Workspace>;
    /**
     * Update entries
     *
     * Writes content of many entries in one workspace lock, with the items of entries.update; a name without content is written as the title. All items are checked before any content changes, and all or none apply. Error messages name the failing item by index. Each entry can appear once. A repeated request with the same Idempotency-Key header returns the first result for 24 hours.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.bulkUpdate({
     *   "items": [
     *     {
     *       "id": "ent_example",
     *       "operations": [
     *         {
     *           "type": "replaceText",
     *           "find": "v1",
     *           "replace": "v2"
     *         }
     *       ]
     *     }
     *   ]
     * });
     */
    bulkUpdate: Operation<"entries.bulkUpdate", Workspace>;
    /**
     * Move an entry
     *
     * Moves the entry to another collection or position. Without order, it keeps its position in the same collection and goes last in a new one. Rejects names already used in the new collection. A move that changes the schema can start a schema migration, which needs confirmedDataLoss when it can remove content.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.move({
     *   "id": "ent_example",
     *   "collectionID": "coll_example"
     * });
     */
    move: Operation<"entries.move", Workspace>;
    /**
     * Move entries
     *
     * Moves many entries in one workspace lock, with the items of entries.move; all or none apply. Moves that need a schema migration aren't supported; move those entries with entries.move. Error messages name the failing item by index. Each entry can appear once.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.bulkMove({
     *   "items": [
     *     {
     *       "id": "ent_example",
     *       "collectionPath": "/Guides"
     *     }
     *   ]
     * });
     */
    bulkMove: Operation<"entries.bulkMove", Workspace>;
    /**
     * Get an entry
     *
     * Returns current entry details, fragments, properties, and recorded schema metadata. Validates content without changing it. expectedSchemaHash must match the recorded schema; schema-less content cannot match it. Use content.get to read published content.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.get({
     *   "id": "ent_example"
     * });
     */
    get: Operation<"entries.get", Workspace>;
    /**
     * List entries
     *
     * Lists entries in the selected collection, or all accessible entries when collectionID is omitted. Pass pagination.nextCursor to the next request while pagination.hasMore is true. The limit is 1 to 100 and defaults to 50.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.entries.list({
     *   "collectionID": "coll_example",
     *   "limit": 20
     * });
     */
    list: Operation<"entries.list", Workspace>;
  };
  trash: {
    /**
     * List the trash
     *
     * Lists deleted entries and collections, newest first. Items deleted with a collection have its ID as parentID. Items are removed for good 30 days after the delete.
     *
     * Required API key permissions: read:entries, read:collections. Write permissions also grant read access for the same resource.
     */
    list: Operation<"trash.list", Workspace>;
    /**
     * Read a deleted entry
     *
     * Returns the content of an entry in the trash, read-only.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.trash.getEntry({
     *   "id": "ent_example"
     * });
     */
    getEntry: Operation<"trash.getEntry", Workspace>;
    /**
     * Restore from the trash
     *
     * Restores items, with what was deleted with them, to their old parent. When the parent is gone, they go to the top level; a name in use gets a number. When the schema changed since the delete, a restore can start a schema migration, which needs confirmedDataLoss.
     *
     * Required API key permissions: entries, collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.trash.restore({
     *   "ids": [
     *     "ent_example"
     *   ]
     * });
     */
    restore: Operation<"trash.restore", Workspace>;
    /**
     * Delete from the trash permanently
     *
     * Removes items, with what was deleted with them, for good. Items in a published version can't be removed until a publish removes them.
     *
     * Required API key permissions: entries, collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.trash.delete({
     *   "ids": [
     *     "ent_example"
     *   ]
     * });
     */
    delete: Operation<"trash.delete", Workspace>;
  };
  extensions: {
    /**
     * Get the extension
     *
     * Returns the installed extension that the token's subject names, including disabled and uninstalled extensions.
     */
    getSelf: Operation<"extensions.getSelf", Workspace>;
    /**
     * Verify a session token
     *
     * Verifies a session token from the extension frontend and returns its member. Tokens of other extensions, expired tokens, and tokens of an earlier extension generation fail with NOT_FOUND. checks evaluates collection and entry actions for the member, in collections the extension can read (restricted collections included), so the backend can authorize the member's request.
     */
    verifySession: Operation<"extensions.verifySession", Workspace>;
    /**
     * List installations
     *
     * Lists the installations of the extension on this instance. Requires an app-level token: an extension JWT without a subject.
     */
    listInstallations: Operation<"extensions.listInstallations", Workspace>;
    /**
     * Get a delivery
     *
     * Returns the event of a delivery to one of the extension's webhooks. Disabled and uninstalled extensions can read only lifecycle deliveries.
     */
    getSelfDelivery: Operation<"extensions.getSelfDelivery", Workspace>;
    /**
     * Get the configuration
     *
     * Returns the extension's configuration, including secret fields, and its revision. Unset fields use their defaults.
     */
    getSelfConfiguration: Operation<"extensions.getSelfConfiguration", Workspace>;
    /**
     * List managed publishable keys
     *
     * Lists the publishable keys that the extension manages. Requires the publishable-keys permission.
     */
    listSelfPublishableKeys: Operation<"extensions.listSelfPublishableKeys", Workspace>;
    /**
     * Create a managed publishable key
     *
     * Creates a publishable key that the extension manages: read:publishing, and ai-answers with answers. Its collections must be readable by the extension. Members see it in API settings and can only delete it. It stops working while the extension is disabled or revoked; losing the permission or read:publishing, or uninstalling, deletes it, and losing ai-answers removes that permission. Up to 10 keys per installation. Requires the publishable-keys permission.
     */
    createSelfPublishableKey: Operation<"extensions.createSelfPublishableKey", Workspace>;
    /**
     * Update a managed publishable key
     *
     * Changes the name, collections, origins, or AI answers of a key that the extension manages. Requires the publishable-keys permission.
     */
    updateSelfPublishableKey: Operation<"extensions.updateSelfPublishableKey", Workspace>;
    /**
     * Delete a managed publishable key
     *
     * Deletes a key that the extension manages, if it exists. Requires the publishable-keys permission.
     */
    deleteSelfPublishableKey: Operation<"extensions.deleteSelfPublishableKey", Workspace>;
    /**
     * Get a storage entry
     *
     * Returns an entry of the extension's storage, or NOT_FOUND.
     */
    getSelfStorageEntry: Operation<"extensions.getSelfStorageEntry", Workspace>;
    /**
     * Set a storage entry
     *
     * Creates or replaces an entry of the extension's storage. Values are JSON up to 128 KiB; the storage holds up to 10,000 entries and 10 MiB.
     */
    setSelfStorageEntry: Operation<"extensions.setSelfStorageEntry", Workspace>;
    /**
     * Delete a storage entry
     *
     * Deletes an entry of the extension's storage, if it exists.
     */
    deleteSelfStorageEntry: Operation<"extensions.deleteSelfStorageEntry", Workspace>;
    /**
     * List storage entries
     *
     * Lists the extension's storage entries in key order, optionally with a key prefix. A page ends early when its values reach 192 KiB.
     */
    listSelfStorageEntries: Operation<"extensions.listSelfStorageEntries", Workspace>;
    /**
     * List custom elements
     *
     * The custom elements that the workspace's active extensions draw in the editor, e.g. Tabs: their props, whether they have content, which child blocks their content accepts, and the elements that belong inside them. Write them in MDX as <Name prop="value">content</Name>. The editor guides edits by these rules and offers a clean-up; the API doesn't enforce them.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     */
    listElements: Operation<"extensions.listElements", Workspace>;
    /**
     * List extension views
     *
     * The workspace's active extensions, with their files and non-secret configuration, for a read-only page that draws their element views. Without backends and granted permissions.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     */
    listViews: Operation<"extensions.listViews", Workspace>;
  };
  collections: {
    /**
     * Create a collection
     *
     * Creates a child collection. Without parentID, uses the workspace root. The name defaults to Untitled. Creation selects an available sibling name with a numeric suffix when needed. Names are trimmed and NFC-normalized. Derived URL slugs must be unique across sibling entries and collections, including case and punctuation variants. Names cannot contain a slash or equal a single dot or two dots. Restricted collections require a session with restricted_collections permission and the Pro plan; API keys cannot create them.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.create({
     *   "name": "Documentation",
     *   "parentID": "coll_example"
     * });
     */
    create: Operation<"collections.create", Workspace>;
    /**
     * Delete collection trees
     *
     * Soft-deletes the selected collections, their descendants, and their entries. The workspace root cannot be deleted. An active schema migration can block this action.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.bulkDelete({
     *   "ids": [
     *     "coll_example"
     *   ]
     * });
     */
    bulkDelete: Operation<"collections.bulkDelete", Workspace>;
    /**
     * Delete a collection tree
     *
     * Soft-deletes the collection, its descendants, and their entries. The workspace root cannot be deleted. An active schema migration can block this action.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.delete({
     *   "id": "coll_example"
     * });
     */
    delete: Operation<"collections.delete", Workspace>;
    /**
     * Rename a collection
     *
     * Updates the collection name. Rejects names already used by a sibling entry or collection. An active schema migration can block this action.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.update({
     *   "id": "coll_example",
     *   "name": "Guides"
     * });
     */
    update: Operation<"collections.update", Workspace>;
    /**
     * Move a collection
     *
     * Moves the collection to another parent or position. Without a new parent, it stays in its parent. Without index, it keeps its position in the same parent and goes last in a new one. Rejects names already used in the new parent. A move that changes the schema can start a schema migration, which needs confirmedDataLoss when it can remove content.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.move({
     *   "id": "coll_example",
     *   "newParentID": "coll_parent"
     * });
     */
    move: Operation<"collections.move", Workspace>;
    /**
     * Get a collection
     *
     * Returns one collection by collectionID, collectionPath, or collectionSlugPath, with its name, path, and ancestors.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.get({
     *   "collectionID": "coll_example"
     * });
     */
    get: Operation<"collections.get", Workspace>;
    /**
     * List collections
     *
     * Lists collections under the selected ancestor. Pass pagination.nextCursor to the next request while pagination.hasMore is true. The limit is 1 to 100.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.collections.list({
     *   "collectionID": "coll_example",
     *   "limit": 20
     * });
     */
    list: Operation<"collections.list", Workspace>;
  };
  comments: {
    /**
     * List comment threads
     *
     * Lists the comment threads of an entry with their comments, oldest first. Use pagination.nextCursor to continue with the same filters.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.list({
     *   "entryID": "ent_example"
     * });
     */
    list: Operation<"comments.list", Workspace>;
    /**
     * Create a comment thread
     *
     * Starts a comment thread on an entry, a block (blockID) or a text range (quote). A quote is plain text as readers see it, with blocks and hard breaks as line breaks (\n). It must occur once in the entry, or in the block when blockID is set, unless offset gives its position. A suggestion replaces a quote within one paragraph, without line breaks; suggest changes whole blocks.
     *
     * Required API key permissions: read:entries, comments. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.createThread({
     *   "entryID": "ent_example",
     *   "quote": "teh",
     *   "content": "Typo",
     *   "suggestion": "the"
     * });
     */
    createThread: Operation<"comments.createThread", Workspace>;
    /**
     * Reply to a comment thread
     *
     * Required API key permissions: read:entries, comments. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.reply({
     *   "threadID": "cth_example",
     *   "content": "Done."
     * });
     */
    reply: Operation<"comments.reply", Workspace>;
    /**
     * Update a comment
     *
     * Changes your own comment.
     *
     * Required API key permissions: read:entries, comments. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.update({
     *   "id": "cmt_example",
     *   "content": "Please check this again."
     * });
     */
    update: Operation<"comments.update", Workspace>;
    /**
     * Delete a comment
     *
     * Deletes your own comment, or any comment with permission to resolve. Deleting the first comment deletes the thread.
     *
     * Required API key permissions: read:entries, comments. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.delete({
     *   "id": "cmt_example"
     * });
     */
    delete: Operation<"comments.delete", Workspace>;
    /**
     * Resolve or reopen a comment thread
     *
     * Resolves a thread, or reopens it with resolved false. A suggestion that no longer applies to the current content can't be reopened; update it instead, which reopens it.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.resolve({
     *   "id": "cth_example",
     *   "resolved": true
     * });
     */
    resolve: Operation<"comments.resolve", Workspace>;
    /**
     * Suggest a change
     *
     * Starts a comment thread that suggests replacing consecutive blocks (blockIDs) with other blocks, inserting blocks (after), or a new entry title (title). Block IDs come from entries.get with contentFormat blocks. People with permission to update the entry can apply it. When your own open suggestion without replies or a note overlaps it, that thread gets the new change, which wins where both change the same words, and returns.
     *
     * Required API key permissions: read:entries, comments. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.suggest({
     *   "entryID": "ent_example",
     *   "blockIDs": [
     *     "blk_example"
     *   ],
     *   "mdx": "New paragraph text."
     * });
     */
    suggest: Operation<"comments.suggest", Workspace>;
    /**
     * Update a suggestion
     *
     * Replaces the change of your own suggestion, against the current content. A suggestion resolved because it no longer applied reopens.
     *
     * Required API key permissions: read:entries, comments. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.updateSuggestion({
     *   "id": "cth_example",
     *   "blockIDs": [
     *     "blk_example"
     *   ],
     *   "mdx": "Other text."
     * });
     */
    updateSuggestion: Operation<"comments.updateSuggestion", Workspace>;
    /**
     * Apply a suggestion
     *
     * Replaces the blocks or the title with the suggested ones and resolves the thread. Edits made since the suggestion was saved are kept; fails when they change the same words, attributes or blocks.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.apply({
     *   "id": "cth_example"
     * });
     */
    apply: Operation<"comments.apply", Workspace>;
    /**
     * Mark a suggestion applied
     *
     * For editors that change the content themselves: marks an open suggestion applied and resolves it, or reopens an applied one, e.g. on undo. The content isn't changed.
     *
     * Required API key permissions: entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.comments.setApplied({
     *   "id": "cth_example",
     *   "applied": true
     * });
     */
    setApplied: Operation<"comments.setApplied", Workspace>;
  };
  content: {
    /**
     * List published collections
     *
     * Returns a flat page of collections from a publication snapshot. The default channel is published. On later pages, pass the returned snapshotID and pagination.nextCursor, and omit channel. Optionally select direct children using collectionID, collectionPath, or collectionSlugPath. Results are ordered by ID, not display order.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.content.listCollections({
     *   "channel": "published",
     *   "limit": 20
     * });
     */
    listCollections: Operation<"content.listCollections", Workspace>;
    /**
     * List published entries
     *
     * Returns a flat page of entries from a publication snapshot. The default channel is published. On later pages, pass the returned snapshotID and pagination.nextCursor, and omit channel. Select direct children using collectionID, collectionPath, or collectionSlugPath, or include nested entries with descendants: true. descendants requires a collection scope. All property filters must match the assigned version. includeContent: true returns validated full content, properties, fragments, assets, and recorded schema metadata. An invalid full item fails the page. Keep the same scope and filters across pages. Results are ordered by ID, not display order.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.content.listEntries({
     *   "channel": "published",
     *   "limit": 20
     * });
     */
    listEntries: Operation<"content.listEntries", Workspace>;
    /**
     * Get a published entry schema
     *
     * Returns the exact recorded effective schema, or null for schema-less content. Uses the same publication access as content.get. Pass its snapshotID for a consistent read; use channel or snapshotID, not both.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.content.getSchema({
     *   "entryID": "ent_example",
     *   "channel": "published"
     * });
     */
    getSchema: Operation<"content.getSchema", Workspace>;
    /**
     * Download a published asset
     *
     * Returns binary image data from a publication snapshot. No API key is required. The asset must belong to the entry in that available snapshot. Use the asset URLs returned with published content.
     *
     * @example
     * await client.content.getAsset({
     *   "workspaceID": "ws_example",
     *   "snapshotID": "snp_example",
     *   "entryID": "ent_example",
     *   "assetID": "ast_example",
     *   "variant": "display"
     * });
     */
    getAsset: Operation<"content.getAsset", Workspace>;
    /**
     * Get published entry content
     *
     * Returns content from a publishing channel or a specific available snapshot. Use channel or snapshotID, never both. The default channel is published. Validates saved content against its recorded schema and returns schema metadata. expectedSchemaHash must match that revision; schema-less content cannot match it. Validation and hash checks run before ETag handling. Supports ETag and If-None-Match; a match returns 304 without a body.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.content.get({
     *   "entryID": "ent_example",
     *   "channel": "published"
     * });
     */
    get: Operation<"content.get", Workspace>;
    /**
     * Get a published collection tree
     *
     * Returns a published collection tree and its snapshot ID. Use channel or snapshotID, never both. The default channel is published. Reuse the snapshot ID for consistent content reads. Supports ETag and If-None-Match; a match returns 304 without a body.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.content.getTree({
     *   "collectionID": "coll_example",
     *   "channel": "published"
     * });
     */
    getTree: Operation<"content.getTree", Workspace>;
  };
  webhooks: {
    /**
     * List webhooks
     *
     * Required API key permissions: read:webhooks. Write permissions also grant read access for the same resource.
     */
    list: Operation<"webhooks.list", Workspace>;
    /**
     * Create a webhook
     *
     * Creates an enabled webhook unless `enabled` is false and returns the signing secret once. The caller must be able to read every resource type its events send, and restricted content when included.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    create: Operation<"webhooks.create", Workspace>;
    /**
     * Get a webhook
     *
     * Required API key permissions: read:webhooks. Write permissions also grant read access for the same resource.
     */
    get: Operation<"webhooks.get", Workspace>;
    /**
     * Update a webhook
     *
     * Checks expectedRevision and validates the merged configuration. A URL change cancels pending deliveries and returns a replacement secret once. Scope changes require authority over the previous and new scope.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    update: Operation<"webhooks.update", Workspace>;
    /**
     * Delete a webhook
     *
     * Cancels pending deliveries and destroys signing keys. Retains history until its original expiry; a deleted endpoint cannot be replayed.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    delete: Operation<"webhooks.delete", Workspace>;
    /**
     * Enable or disable webhooks
     *
     * Applies the state to every listed webhook in one transaction, checking each expectedRevision. Enabling checks the scope authority and destination of each webhook. Webhooks already in the state are unchanged.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    bulkSetEnabled: Operation<"webhooks.bulkSetEnabled", Workspace>;
    /**
     * Delete webhooks
     *
     * Deletes every listed webhook in one transaction, checking each expectedRevision. Each deletion cancels pending deliveries and destroys signing keys; history stays until its original expiry.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    bulkDelete: Operation<"webhooks.bulkDelete", Workspace>;
    /**
     * Rotate a webhook secret
     *
     * Returns a new secret once. Overlap keeps the old secret valid for 24 hours. Immediate rotation retires it at once. Normal rotation conflicts while a previous overlap remains active.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    rotateSecret: Operation<"webhooks.rotateSecret", Workspace>;
    /**
     * Send a webhook test
     *
     * Schedules one signed synthetic attempt for this endpoint, including when disabled. The event must be selected by the endpoint. It does not enable the endpoint or change content.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    sendTest: Operation<"webhooks.sendTest", Workspace>;
    /**
     * List webhook deliveries
     *
     * Returns unexpired history, including for a deleted endpoint. Metadata does not include event payloads.
     *
     * Required API key permissions: read:webhooks. Write permissions also grant read access for the same resource.
     */
    listDeliveries: Operation<"webhooks.listDeliveries", Workspace>;
    /**
     * Get a webhook delivery
     *
     * Returns retained delivery metadata and, with content authority, the immutable event payload. Expired deliveries return not found even before physical cleanup.
     *
     * Required API key permissions: read:webhooks. Write permissions also grant read access for the same resource.
     */
    getDelivery: Operation<"webhooks.getDelivery", Workspace>;
    /**
     * List delivery runs
     *
     * Required API key permissions: read:webhooks. Write permissions also grant read access for the same resource.
     */
    listRuns: Operation<"webhooks.listRuns", Workspace>;
    /**
     * List delivery attempts
     *
     * Required API key permissions: read:webhooks. Write permissions also grant read access for the same resource.
     */
    listAttempts: Operation<"webhooks.listAttempts", Workspace>;
    /**
     * Redeliver a webhook event
     *
     * Checks the reviewed destination revision and current scope authority. Reuses the original event ID, payload, and expiry. Returns a conflict if a run is active, or the endpoint is disabled or deleted.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    redeliver: Operation<"webhooks.redeliver", Workspace>;
    /**
     * Redeliver webhook events
     *
     * Replays every listed delivery in one transaction with the same checks as a single redelivery. Any ineligible delivery fails the whole request. Counts as one request for rate limiting.
     *
     * Required API key permissions: webhooks. Write permissions also grant read access for the same resource.
     */
    bulkRedeliver: Operation<"webhooks.bulkRedeliver", Workspace>;
  };
  roles: {
    /**
     * List roles
     *
     * Returns workspace roles and their permissions.
     *
     * Required API key permissions: read:roles. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.roles.list({});
     */
    list: Operation<"roles.list", Workspace>;
    /**
     * Create a role
     *
     * Creates a workspace role. Names are unique without regard to case and must contain 1 to 50 characters after trimming. Requires the Pro plan and permission to delegate the selected permissions.
     *
     * Required API key permissions: roles. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.roles.create({
     *   "name": "Editor",
     *   "permissions": [
     *     "content"
     *   ]
     * });
     */
    create: Operation<"roles.create", Workspace>;
    /**
     * Update a role
     *
     * Changes a role name or permissions. Names are unique without regard to case. Requires the Pro plan and permission to delegate the selected permissions. Built-in roles have additional restrictions.
     *
     * Required API key permissions: roles. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.roles.update({
     *   "id": "rl_example",
     *   "name": "Content editor"
     * });
     */
    update: Operation<"roles.update", Workspace>;
    /**
     * Delete a role
     *
     * Deletes a custom role and updates its assignments. Built-in roles cannot be deleted. Requires the Pro plan.
     *
     * Required API key permissions: roles. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.roles.delete({
     *   "id": "rl_example"
     * });
     */
    delete: Operation<"roles.delete", Workspace>;
  };
  search: {
    /**
     * Search current content
     *
     * Searches current entry content by text and optional property filters. Up to 20 filters and 50 results are allowed. Semantic search is optional, uses 1 AI credit, and has a separate rate limit.
     *
     * Required API key permissions: read:entries, read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.search.current({
     *   "query": "installation",
     *   "limit": 10
     * });
     */
    current: Operation<"search.current", Workspace>;
    /**
     * Search published content
     *
     * Searches content published to the required channel. Up to 20 filters and 50 results are allowed. Semantic search is optional, uses 1 AI credit, and has a separate rate limit.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.search.published({
     *   "query": "installation",
     *   "channel": "published",
     *   "limit": 10
     * });
     */
    published: Operation<"search.published", Workspace>;
    /**
     * Ask AI about current content
     *
     * Returns a complete answer with the numbered sources that it cites. Requires explicit ai-answers permission in addition to content read permissions. Accepts up to 1,000 question characters, 10 history messages of up to 4,000 characters each, and 20 property filters. Uses 10 AI credits and the Ask AI rate limit. Use a secret key on your server, or a publishable key for published content.
     *
     * Required API key permissions: ai-answers, read:entries, read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.search.askCurrent({
     *   "question": "How do I install Andesine?"
     * });
     */
    askCurrent: Operation<"search.askCurrent", Workspace>;
    /**
     * Ask AI about published content
     *
     * Returns a complete answer with the numbered sources that it cites. Requires explicit ai-answers permission in addition to content read permissions. Accepts up to 1,000 question characters, 10 history messages of up to 4,000 characters each, and 20 property filters. Uses 10 AI credits and the Ask AI rate limit. Use a secret key on your server, or a publishable key for published content.
     *
     * Required API key permissions: ai-answers, read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.search.askPublished({
     *   "question": "How do I install Andesine?",
     *   "channel": "published"
     * });
     */
    askPublished: Operation<"search.askPublished", Workspace>;
    /**
     * Stream an AI answer about current content
     *
     * Emits sources, textDelta, and completed events over SSE. The sources event has all sources that the answer can use, and the completed event only those that it cites. Uses the same inputs, permissions, AI credits, and rate limit as complete answers. Stream errors use SSE error frames. Never reconnect automatically.
     *
     * Required API key permissions: ai-answers, read:entries, read:collections. Write permissions also grant read access for the same resource.
     */
    askCurrentStream: Operation<"search.askCurrentStream", Workspace>;
    /**
     * Stream an AI answer about published content
     *
     * Emits sources, textDelta, and completed events over SSE. The sources event has all sources that the answer can use, and the completed event only those that it cites. Uses the same inputs, permissions, AI credits, and rate limit as complete answers. Stream errors use SSE error frames. Never reconnect automatically.
     *
     * Required API key permissions: ai-answers, read:publishing. Write permissions also grant read access for the same resource.
     */
    askPublishedStream: Operation<"search.askPublishedStream", Workspace>;
  };
  shares: {
    /**
     * List shares
     *
     * Lists the link and the email shares of an entry.
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.list({
     *   "entryID": "ent_example"
     * });
     */
    list: Operation<"shares.list", Workspace>;
    /**
     * Share an entry by email
     *
     * Shares an entry with one person and sends them an email. They sign in with the email address to open it.
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.invite({
     *   "entryID": "ent_example",
     *   "email": "jane@example.com",
     *   "access": "comment"
     * });
     */
    invite: Operation<"shares.invite", Workspace>;
    /**
     * List shared entries
     *
     * Lists the entries that you can share and that have shares, by name, with their shares. Use pagination.nextCursor to continue with the same filters.
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.listEntries({
     *   "kind": "link"
     * });
     */
    listEntries: Operation<"shares.listEntries", Workspace>;
    /**
     * List identified visitors
     *
     * Lists the email addresses that the entries you can share are shared with, by address. Remove an address's shares with deleteMany to revoke its access.
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.listVisitors({});
     */
    listVisitors: Operation<"shares.listVisitors", Workspace>;
    /**
     * Remove shares
     *
     * Removes shares, e.g. all of an entry's. Their visitors lose access at once.
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.deleteMany({
     *   "ids": [
     *     "shr_example"
     *   ]
     * });
     */
    deleteMany: Operation<"shares.deleteMany", Workspace>;
    /**
     * Create or reset the share link
     *
     * Creates the link share of an entry. When it exists, it is replaced by a new share with a new ID and token: the old link and its visitors stop working.
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.createLink({
     *   "entryID": "ent_example",
     *   "access": "comment"
     * });
     */
    createLink: Operation<"shares.createLink", Workspace>;
    /**
     * Update a share
     *
     * Required API key permissions: read:entries, sharing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.shares.update({
     *   "id": "shr_example",
     *   "access": "view"
     * });
     */
    update: Operation<"shares.update", Workspace>;
  };
  schemas: {
    /**
     * Create a local collection schema
     *
     * Creates a local schema draft for the collection. Use schemas.get to inspect local and effective schemas.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemas.create({
     *   "collectionID": "coll_example"
     * });
     */
    create: Operation<"schemas.create", Workspace>;
    /**
     * Delete a local schema
     *
     * Removes the local schema and recalculates inherited schemas. This can start a content migration. Review possible content removal before setting confirmedDataLoss. Use schemaMigrations.get with a returned migrationID.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemas.delete({
     *   "schemaID": "sch_example",
     *   "confirmedDataLoss": false
     * });
     */
    delete: Operation<"schemas.delete", Workspace>;
    /**
     * Get an exact schema revision
     *
     * Returns the recorded effective definition, including inherited fields. Requires read access to the revision's collection. The definition is independent of the currently active schema.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemas.getRevision({
     *   "revisionID": "schr_example"
     * });
     */
    getRevision: Operation<"schemas.getRevision", Workspace>;
    /**
     * Get collection schemas
     *
     * Returns local and effective schema details for the collection, including inheritance.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemas.get({
     *   "collectionID": "coll_example"
     * });
     */
    get: Operation<"schemas.get", Workspace>;
    /**
     * Update a schema draft
     *
     * Replaces the fields of the local schema draft. People editing the draft see the change live. Fields keep their content in entries by ID, so reuse the IDs from schemas.get. Inherited fields stay as they are; don't include them. Entries don't change until schemas.apply.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemas.updateDraft({
     *   "schemaID": "sch_example",
     *   "definition": {
     *     "formatVersion": 1,
     *     "fields": [
     *       {
     *         "id": "summary",
     *         "kind": "property",
     *         "label": "Summary",
     *         "type": "text",
     *         "initialValue": "",
     *         "options": []
     *       }
     *     ]
     *   }
     * });
     */
    updateDraft: Operation<"schemas.updateDraft", Workspace>;
    /**
     * Apply a schema draft
     *
     * Creates a schema version from the draft, or from definition, and starts any required migration of affected entry content. With definition, the draft is replaced only if the apply succeeds. Review possible content removal before calling: confirmedDataLoss must be true. Use schemaMigrations.get to follow a returned migrationID.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemas.apply({
     *   "schemaID": "sch_example",
     *   "confirmedDataLoss": true,
     *   "name": "Reviewed schema"
     * });
     */
    apply: Operation<"schemas.apply", Workspace>;
  };
  schemaMigrations: {
    /**
     * List entries with migration content loss
     *
     * Lists accessible, non-deleted entries that lost content in a completed migration. Returns an empty page until completion. Use pagination.nextCursor to continue.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaMigrations.listContentLossEntries({
     *   "id": "smg_example",
     *   "limit": 20
     * });
     */
    listContentLossEntries: Operation<"schemaMigrations.listContentLossEntries", Workspace>;
    /**
     * Get the active schema migration
     *
     * Returns the active migration for a collection, or null when none is active.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaMigrations.getActive({
     *   "collectionID": "coll_example"
     * });
     */
    getActive: Operation<"schemaMigrations.getActive", Workspace>;
    /**
     * Get schema migration status
     *
     * Returns bounded migration progress and status. Use schemaMigrations.listContentLossEntries for per-entry content loss details. Check status before repeating an operation blocked by this migration.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaMigrations.get({
     *   "id": "smg_example"
     * });
     */
    get: Operation<"schemaMigrations.get", Workspace>;
  };
  schemaVersions: {
    /**
     * List schema versions
     *
     * Lists versions of a local collection schema. Pass pagination.nextCursor to the next request while pagination.hasMore is true. The limit is 1 to 100.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaVersions.list({
     *   "schemaID": "sch_example",
     *   "limit": 20
     * });
     */
    list: Operation<"schemaVersions.list", Workspace>;
    /**
     * Get a schema version
     *
     * Returns a saved schema version and its definition.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaVersions.get({
     *   "id": "schv_example"
     * });
     */
    get: Operation<"schemaVersions.get", Workspace>;
    /**
     * Rename a schema version
     *
     * Changes the saved version name. Set name to null to remove the name.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaVersions.update({
     *   "id": "schv_example",
     *   "name": "Reviewed schema"
     * });
     */
    update: Operation<"schemaVersions.update", Workspace>;
    /**
     * Restore a schema version
     *
     * Restores the selected definition and starts any required content migration. Review possible content removal before calling: confirmedDataLoss must be true. Use schemaMigrations.get to follow a returned migrationID.
     *
     * Required API key permissions: collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.schemaVersions.revert({
     *   "id": "schv_example",
     *   "confirmedDataLoss": true
     * });
     */
    revert: Operation<"schemaVersions.revert", Workspace>;
  };
  memberships: {
    /**
     * List workspace members
     *
     * Lists workspace memberships with role and user details. Use pagination.nextCursor to continue with the same filters; concurrent changes can affect later pages.
     *
     * Required API key permissions: read:memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.list({});
     */
    list: Operation<"memberships.list", Workspace>;
    /**
     * Invite a workspace member
     *
     * Creates an invitation and attempts email delivery. Check emailDelivery in the result. With link instead of email, creates a single-use link that anyone can accept, with emailDelivery manual. Requires the Pro plan and permission to delegate the selected role. Existing membership or pending invitation returns a conflict.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.invite({
     *   "email": "editor@example.com",
     *   "roleID": "rl_example"
     * });
     */
    invite: Operation<"memberships.invite", Workspace>;
    /**
     * Update a membership
     *
     * Assigns a new role to a member, switches a membership between member and guest, or deactivates or reactivates a guest. Switching to member needs roleID and removes the guest's collection grants; switching to guest keeps only collection grants. A guest deactivated here stays deactivated until reactivated here. Requires the Pro plan and permission to delegate the roles. Administrator assignments have additional restrictions.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.update({
     *   "id": "ms_example",
     *   "roleID": "rl_example"
     * });
     */
    update: Operation<"memberships.update", Workspace>;
    /**
     * Remove a workspace member
     *
     * Removes the membership and its workspace access. Administrator memberships have additional restrictions.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.remove({
     *   "id": "ms_example"
     * });
     */
    remove: Operation<"memberships.remove", Workspace>;
    /**
     * List a membership's collections
     *
     * Lists the collections granted directly to a guest or member, with their roles; for members, restricted collections only. Group grants and collections you can't access are not included.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.listAccess({
     *   "id": "ms_example"
     * });
     */
    listAccess: Operation<"memberships.listAccess", Workspace>;
    /**
     * Set a membership's collections
     *
     * Replaces the collections granted directly to a guest or member. Guests get access to these collections only, and only the content and comments permissions of each role apply. Guests can't be granted collections inside a restricted collection, only the restricted collection itself. Members can be granted restricted collections only. Grants on collections you can't access stay. Requires permission to delegate the roles.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.setAccess({
     *   "id": "ms_example",
     *   "collections": [
     *     {
     *       "collectionID": "col_example",
     *       "roleID": "rl_example"
     *     }
     *   ]
     * });
     */
    setAccess: Operation<"memberships.setAccess", Workspace>;
    /**
     * List invitations
     *
     * Lists pending, unexpired workspace invitations. Use pagination.nextCursor to continue. Requires the Pro plan.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.listInvites({});
     */
    listInvites: Operation<"memberships.listInvites", Workspace>;
    /**
     * Resend an invitation
     *
     * Attempts email delivery again for a pending invitation. Check emailDelivery in the result. Requires the Pro plan.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.resendInvite({
     *   "id": "inv_example"
     * });
     */
    resendInvite: Operation<"memberships.resendInvite", Workspace>;
    /**
     * Revoke an invitation
     *
     * Revokes a pending invitation so it can no longer be accepted. Requires the Pro plan.
     *
     * Required API key permissions: memberships. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.memberships.revokeInvite({
     *   "id": "inv_example"
     * });
     */
    revokeInvite: Operation<"memberships.revokeInvite", Workspace>;
  };
  notifications: {
    /**
     * List notifications
     *
     * Lists your notifications in the workspace, newest first: mentions, replies in your threads, your resolved threads and suggestions, and people properties you were added to. Signed-in users only; API keys can't call it.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     */
    list: Operation<"notifications.list", Workspace>;
    /**
     * Mark notifications as read or unread
     *
     * Marks your notifications as read, or as unread with `read: false`: the given ones, those of a comment thread, or all when neither is set.
     *
     * Required API key permissions: read:entries. Write permissions also grant read access for the same resource.
     */
    markRead: Operation<"notifications.markRead", Workspace>;
  };
  publishing: {
    /**
     * Configure collection publishing
     *
     * Enables publishing for a collection, or disables it and unpublishes its tree from all channels. When enabling, publish can also publish the latest entry versions.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.setCollection({
     *   "collectionID": "coll_example",
     *   "enabled": true,
     *   "publish": false
     * });
     */
    setCollection: Operation<"publishing.setCollection", Workspace>;
    /**
     * Publish a collection tree
     *
     * Publishes the latest entry versions in a publishing-enabled collection tree to the channel. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.publishCollection({
     *   "collectionID": "coll_example",
     *   "channel": "published"
     * });
     */
    publishCollection: Operation<"publishing.publishCollection", Workspace>;
    /**
     * Unpublish a collection tree
     *
     * Removes publication assignments for a collection tree from the channel. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.unpublishCollection({
     *   "collectionID": "coll_example",
     *   "channel": "published"
     * });
     */
    unpublishCollection: Operation<"publishing.unpublishCollection", Workspace>;
    /**
     * Configure publishing for collections
     *
     * Enables publishing for the selected collections, or disables it and unpublishes their trees from all channels. When enabling, publish can also publish the latest entry versions.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.bulkSetCollections({
     *   "ids": [
     *     "coll_example"
     *   ],
     *   "enabled": true,
     *   "publish": false
     * });
     */
    bulkSetCollections: Operation<"publishing.bulkSetCollections", Workspace>;
    /**
     * Publish collection trees
     *
     * Publishes the latest entry versions in the selected publishing-enabled collection trees. At least one ID is required. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.bulkPublishCollections({
     *   "ids": [
     *     "coll_example"
     *   ],
     *   "channel": "published"
     * });
     */
    bulkPublishCollections: Operation<"publishing.bulkPublishCollections", Workspace>;
    /**
     * Unpublish collection trees
     *
     * Removes publication assignments for the selected collection trees from the channel. At least one ID is required. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.bulkUnpublishCollections({
     *   "ids": [
     *     "coll_example"
     *   ],
     *   "channel": "published"
     * });
     */
    bulkUnpublishCollections: Operation<"publishing.bulkUnpublishCollections", Workspace>;
    /**
     * Publish an entry
     *
     * Publishes an existing version, or the latest entry content if versionID is omitted. The entry must be in a publishing-enabled collection. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.publishEntry({
     *   "entryID": "ent_example",
     *   "channel": "published"
     * });
     */
    publishEntry: Operation<"publishing.publishEntry", Workspace>;
    /**
     * Unpublish an entry
     *
     * Removes the entry publication from the channel. Supply versionID to require that version to be assigned; a changed assignment returns a conflict. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.unpublishEntry({
     *   "entryID": "ent_example",
     *   "channel": "published",
     *   "versionID": "ver_example"
     * });
     */
    unpublishEntry: Operation<"publishing.unpublishEntry", Workspace>;
    /**
     * Publish entries
     *
     * Publishes the selected entries with optional version IDs. Entries must be in publishing-enabled collections. At least one entry is required. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.bulkPublishEntries({
     *   "entries": [
     *     {
     *       "entryID": "ent_example"
     *     }
     *   ],
     *   "channel": "published"
     * });
     */
    bulkPublishEntries: Operation<"publishing.bulkPublishEntries", Workspace>;
    /**
     * Unpublish entries
     *
     * Removes publication assignments for the selected entries from the channel. At least one ID is required. The default channel is published. Supply expectedSnapshotID from a prior channel read to reject concurrent publication changes.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.bulkUnpublishEntries({
     *   "ids": [
     *     "ent_example"
     *   ],
     *   "channel": "published"
     * });
     */
    bulkUnpublishEntries: Operation<"publishing.bulkUnpublishEntries", Workspace>;
    /**
     * Revert pending publishing changes
     *
     * Restores selected drafts to the reviewed publication snapshot. This can remove unpublished items and replace draft content. First review publishing.getChannelContent and pass its snapshotID. Use all: true or specific collectionIDs/entryIDs, never both. Requires read:publishing and entries, plus write access to affected resources.
     *
     * Required API key permissions: read:publishing, entries. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.revertChanges({
     *   "collectionID": "coll_example",
     *   "snapshotID": "snp_example",
     *   "entryIDs": [
     *     "ent_example"
     *   ],
     *   "channel": "published"
     * });
     */
    revertChanges: Operation<"publishing.revertChanges", Workspace>;
    /**
     * Get a published entry version
     *
     * Returns the entry version assigned to a channel, or to an explicit available snapshot, with its recorded schema metadata. Validates content against that revision. expectedSchemaHash must match it; schema-less content cannot match it. The default channel is published.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.getEntryVersion({
     *   "entryID": "ent_example",
     *   "channel": "published"
     * });
     */
    getEntryVersion: Operation<"publishing.getEntryVersion", Workspace>;
    /**
     * List entry publications
     *
     * Returns the entry publication assignments across channels.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.listEntryPublications({
     *   "entryID": "ent_example"
     * });
     */
    listEntryPublications: Operation<"publishing.listEntryPublications", Workspace>;
    /**
     * List publishing channels
     *
     * Returns workspace publishing channels. Set includeAssignmentCount to include entry assignment counts.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.listChannels({
     *   "includeAssignmentCount": true
     * });
     */
    listChannels: Operation<"publishing.listChannels", Workspace>;
    /**
     * Create a publishing channel
     *
     * Creates a publishing channel from its display name and returns the generated channel code.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.createChannel({
     *   "name": "Preview"
     * });
     */
    createChannel: Operation<"publishing.createChannel", Workspace>;
    /**
     * Get channel content and pending changes
     *
     * Returns publication state and pending changes for a publishing root, with the snapshot ID needed to review and revert changes.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.getChannelContent({
     *   "channel": "published",
     *   "collectionID": "coll_example"
     * });
     */
    getChannelContent: Operation<"publishing.getChannelContent", Workspace>;
    /**
     * Rename a publishing channel
     *
     * Changes the display name of a publishing channel. The channel code, which content reads and webhooks use, doesn't change.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.updateChannel({
     *   "code": "preview",
     *   "name": "Staging"
     * });
     */
    updateChannel: Operation<"publishing.updateChannel", Workspace>;
    /**
     * Delete a publishing channel
     *
     * Deletes a custom channel and its publication assignments. The default published channel cannot be deleted.
     *
     * Required API key permissions: publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.publishing.deleteChannel({
     *   "code": "preview"
     * });
     */
    deleteChannel: Operation<"publishing.deleteChannel", Workspace>;
  };
  workspaces: {
    /**
     * List available workspaces
     *
     * Lists workspaces available to the OAuth user, with current role permissions and plan access. Browser sessions can list workspaces across signed-in accounts. Does not require workspace selection and does not count toward API usage.
     */
    list: Operation<"workspaces.list", Workspace>;
  };
  versions: {
    /**
     * Create an entry version
     *
     * Saves a version of the current entry content, or of supplied document (ProseMirror JSON) or mdx, which must match the editor and the entry's collection schema. Never changes the current content. Optionally assigns a name. Publish the version with publishing.publishEntry. A repeated request with the same Idempotency-Key header returns the first result for 24 hours.
     *
     * Required API key permissions: versions. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.versions.create({
     *   "entryID": "ent_example",
     *   "name": "Before release"
     * });
     */
    create: Operation<"versions.create", Workspace>;
    /**
     * List entry versions
     *
     * Lists saved entry versions. Pass pagination.nextCursor to the next request while pagination.hasMore is true. The limit is 1 to 100.
     *
     * Required API key permissions: read:versions. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.versions.list({
     *   "entryID": "ent_example",
     *   "limit": 20
     * });
     */
    list: Operation<"versions.list", Workspace>;
    /**
     * Get an entry version
     *
     * Returns the saved content and recorded schema metadata of an entry version. Validates against its recorded revision, including historical versions. expectedSchemaHash must match that revision; schema-less content cannot match it.
     *
     * Required API key permissions: read:versions. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.versions.get({
     *   "id": "ver_example"
     * });
     */
    get: Operation<"versions.get", Workspace>;
    /**
     * Rename an entry version
     *
     * Changes the saved version name. Set name to null to remove the name.
     *
     * Required API key permissions: versions. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.versions.update({
     *   "id": "ver_example",
     *   "name": "Release candidate"
     * });
     */
    update: Operation<"versions.update", Workspace>;
    /**
     * Restore an entry version
     *
     * Restores saved content to the current entry and returns the resulting version. An active schema migration can block this action.
     *
     * Required API key permissions: versions. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.versions.revert({
     *   "id": "ver_example"
     * });
     */
    revert: Operation<"versions.revert", Workspace>;
  };
  typeMetadata: {
    /**
     * Get current content type metadata
     *
     * Read-only bulk metadata for type generation. Returns one consistent database snapshot of accessible collections and their active effective schemas, including inheritance. Optional entry/tree data requires read:entries in addition to read:collections. Explicit unavailable collection selectors fail. Active schema migrations in the selected collections return a conflict. No entry content is loaded. Schema-free collections use general types without warnings.
     *
     * Required API key permissions: read:collections. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.typeMetadata.getCurrent({
     *   "collections": [
     *     "/Tutorials"
     *   ],
     *   "includeEntries": false
     * });
     */
    getCurrent: Operation<"typeMetadata.getCurrent", Workspace>;
    /**
     * Get published content type metadata
     *
     * Read-only bulk metadata for type generation. Resolves a channel once (published by default), or reads a retained snapshot. Uses publication paths, names, and exact entry-version schema revisions; never substitutes current schemas. Supports mixed revisions and schema-free entries. Empty collections use general types without warnings. Includes selected subtrees; no selectors means all published collections and root entries. Publication-access rules match content.get. No entry content is loaded. Reuse source.snapshotID for related reads. The fingerprint changes only when returned type metadata changes, not when content-only publication creates a new snapshot.
     *
     * Required API key permissions: read:publishing. Write permissions also grant read access for the same resource.
     *
     * @example
     * await client.typeMetadata.getPublished({
     *   "channel": "published",
     *   "collections": [
     *     "/Tutorials"
     *   ]
     * });
     */
    getPublished: Operation<"typeMetadata.getPublished", Workspace>;
  };
}

const createResources = <Workspace extends WorkspaceTypeMap = WorkspaceTypeMap>(
  request: Requester
): APIResources<Workspace> => ({
  assets: {
    search: operation<"assets.search", Workspace>(request, {
      method: "get",
      path: "/assets/search",
      pathParams: [],
      queryParams: ["query", "checksum", "semantic", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    importURL: operation<"assets.importURL", Workspace>(request, {
      method: "post",
      path: "/assets/imports",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    register: operation<"assets.register", Workspace>(request, {
      method: "post",
      path: "/assets/uploads",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    upload: operation<"assets.upload", Workspace>(request, {
      method: "put",
      path: "/assets/{assetID}/upload",
      pathParams: ["assetID"],
      queryParams: [],
      body: true,
      multipart: true,
      binary: false,
      anonymous: false
    }),
    get: operation<"assets.get", Workspace>(request, {
      method: "get",
      path: "/assets/{assetID}",
      pathParams: ["assetID"],
      queryParams: ["entryID", "urlExpiresIn"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listForEntry: operation<"assets.listForEntry", Workspace>(request, {
      method: "get",
      path: "/assets/entries/{entryID}",
      pathParams: ["entryID"],
      queryParams: ["urlExpiresIn"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  auth: {
    getIdentity: operation<"auth.getIdentity", Workspace>(request, {
      method: "get",
      path: "/identity",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  instance: {
    get: operation<"instance.get", Workspace>(request, {
      method: "get",
      path: "/instance",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  entries: {
    create: operation<"entries.create", Workspace>(request, {
      idempotent: true,
      method: "post",
      path: "/entries",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkDelete: operation<"entries.bulkDelete", Workspace>(request, {
      method: "post",
      path: "/entries/bulk/delete",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"entries.delete", Workspace>(request, {
      method: "delete",
      path: "/entries/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"entries.update", Workspace>(request, {
      idempotent: true,
      method: "put",
      path: "/entries/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkUpdate: operation<"entries.bulkUpdate", Workspace>(request, {
      idempotent: true,
      method: "post",
      path: "/entries/bulk/update",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    move: operation<"entries.move", Workspace>(request, {
      method: "post",
      path: "/entries/{id}/move",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkMove: operation<"entries.bulkMove", Workspace>(request, {
      method: "post",
      path: "/entries/bulk/move",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"entries.get", Workspace>(request, {
      method: "get",
      path: "/entries/get",
      pathParams: [],
      queryParams: ["id", "path", "slugPath", "expectedSchemaHash", "contentFormat"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    list: operation<"entries.list", Workspace>(request, {
      method: "get",
      path: "/entries/list",
      pathParams: [],
      queryParams: [
        "collectionID",
        "collectionPath",
        "collectionSlugPath",
        "cursor",
        "limit",
        "includeHidden"
      ],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  trash: {
    list: operation<"trash.list", Workspace>(request, {
      method: "get",
      path: "/trash",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getEntry: operation<"trash.getEntry", Workspace>(request, {
      method: "get",
      path: "/trash/entries/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    restore: operation<"trash.restore", Workspace>(request, {
      method: "post",
      path: "/trash/restore",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"trash.delete", Workspace>(request, {
      method: "post",
      path: "/trash/delete",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  extensions: {
    getSelf: operation<"extensions.getSelf", Workspace>(request, {
      method: "get",
      path: "/extensions/self",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    verifySession: operation<"extensions.verifySession", Workspace>(request, {
      method: "post",
      path: "/extensions/self/sessions/verify",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listInstallations: operation<"extensions.listInstallations", Workspace>(request, {
      method: "get",
      path: "/extensions/self/installations",
      pathParams: [],
      queryParams: ["after", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getSelfDelivery: operation<"extensions.getSelfDelivery", Workspace>(request, {
      method: "get",
      path: "/extensions/self/deliveries/{deliveryID}",
      pathParams: ["deliveryID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getSelfConfiguration: operation<"extensions.getSelfConfiguration", Workspace>(request, {
      method: "get",
      path: "/extensions/self/configuration",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listSelfPublishableKeys: operation<"extensions.listSelfPublishableKeys", Workspace>(request, {
      method: "get",
      path: "/extensions/self/publishable-keys",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    createSelfPublishableKey: operation<"extensions.createSelfPublishableKey", Workspace>(request, {
      method: "post",
      path: "/extensions/self/publishable-keys",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    updateSelfPublishableKey: operation<"extensions.updateSelfPublishableKey", Workspace>(request, {
      method: "patch",
      path: "/extensions/self/publishable-keys/{keyID}",
      pathParams: ["keyID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    deleteSelfPublishableKey: operation<"extensions.deleteSelfPublishableKey", Workspace>(request, {
      method: "delete",
      path: "/extensions/self/publishable-keys/{keyID}",
      pathParams: ["keyID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getSelfStorageEntry: operation<"extensions.getSelfStorageEntry", Workspace>(request, {
      method: "get",
      path: "/extensions/self/storage/entry",
      pathParams: [],
      queryParams: ["key"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    setSelfStorageEntry: operation<"extensions.setSelfStorageEntry", Workspace>(request, {
      method: "put",
      path: "/extensions/self/storage/entry",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    deleteSelfStorageEntry: operation<"extensions.deleteSelfStorageEntry", Workspace>(request, {
      method: "delete",
      path: "/extensions/self/storage/entry",
      pathParams: [],
      queryParams: ["key"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listSelfStorageEntries: operation<"extensions.listSelfStorageEntries", Workspace>(request, {
      method: "get",
      path: "/extensions/self/storage",
      pathParams: [],
      queryParams: ["prefix", "after", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listElements: operation<"extensions.listElements", Workspace>(request, {
      method: "get",
      path: "/extensions/elements",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listViews: operation<"extensions.listViews", Workspace>(request, {
      method: "get",
      path: "/extensions/views",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  collections: {
    create: operation<"collections.create", Workspace>(request, {
      method: "post",
      path: "/collections",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkDelete: operation<"collections.bulkDelete", Workspace>(request, {
      method: "post",
      path: "/collections/bulk/delete",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"collections.delete", Workspace>(request, {
      method: "delete",
      path: "/collections/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"collections.update", Workspace>(request, {
      method: "put",
      path: "/collections/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    move: operation<"collections.move", Workspace>(request, {
      method: "post",
      path: "/collections/{id}/move",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"collections.get", Workspace>(request, {
      method: "get",
      path: "/collections/get",
      pathParams: [],
      queryParams: ["collectionID", "collectionPath", "collectionSlugPath"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    list: operation<"collections.list", Workspace>(request, {
      method: "get",
      path: "/collections/list",
      pathParams: [],
      queryParams: [
        "collectionID",
        "collectionPath",
        "collectionSlugPath",
        "cursor",
        "limit",
        "includeHidden"
      ],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  comments: {
    list: operation<"comments.list", Workspace>(request, {
      method: "get",
      path: "/entries/{entryID}/comment-threads",
      pathParams: ["entryID"],
      queryParams: ["cursor", "limit", "resolved"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    createThread: operation<"comments.createThread", Workspace>(request, {
      method: "post",
      path: "/entries/{entryID}/comment-threads",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    reply: operation<"comments.reply", Workspace>(request, {
      method: "post",
      path: "/comment-threads/{threadID}/comments",
      pathParams: ["threadID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"comments.update", Workspace>(request, {
      method: "patch",
      path: "/comments/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"comments.delete", Workspace>(request, {
      method: "delete",
      path: "/comments/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    resolve: operation<"comments.resolve", Workspace>(request, {
      method: "post",
      path: "/comment-threads/{id}/resolve",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    suggest: operation<"comments.suggest", Workspace>(request, {
      method: "post",
      path: "/entries/{entryID}/suggestions",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    updateSuggestion: operation<"comments.updateSuggestion", Workspace>(request, {
      method: "put",
      path: "/comment-threads/{id}/suggestion",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    apply: operation<"comments.apply", Workspace>(request, {
      method: "post",
      path: "/comment-threads/{id}/apply",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    setApplied: operation<"comments.setApplied", Workspace>(request, {
      method: "put",
      path: "/comment-threads/{id}/applied",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  content: {
    listCollections: operation<"content.listCollections", Workspace>(request, {
      method: "get",
      path: "/content/collections",
      pathParams: [],
      queryParams: [
        "cursor",
        "limit",
        "collectionID",
        "collectionPath",
        "collectionSlugPath",
        "channel",
        "snapshotID"
      ],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listEntries: operation<"content.listEntries", Workspace>(request, {
      method: "get",
      path: "/content/entries",
      pathParams: [],
      queryParams: [
        "cursor",
        "limit",
        "collectionID",
        "collectionPath",
        "collectionSlugPath",
        "channel",
        "snapshotID",
        "descendants",
        "includeContent",
        "filters"
      ],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getSchema: operation<"content.getSchema", Workspace>(request, {
      method: "get",
      path: "/content/entries/schema",
      pathParams: [],
      queryParams: ["entryID", "path", "slugPath", "channel", "snapshotID"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getAsset: operation<"content.getAsset", Workspace>(request, {
      method: "get",
      path: "/content/assets/{workspaceID}/{snapshotID}/{entryID}/{assetID}/{variant}",
      pathParams: ["workspaceID", "snapshotID", "entryID", "assetID", "variant"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: true,
      anonymous: true
    }),
    get: operation<"content.get", Workspace>(request, {
      method: "get",
      path: "/content/entries/get",
      pathParams: [],
      queryParams: [
        "entryID",
        "path",
        "slugPath",
        "expectedSchemaHash",
        "channel",
        "snapshotID",
        "contentFormat"
      ],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getTree: operation<"content.getTree", Workspace>(request, {
      method: "get",
      path: "/content/tree",
      pathParams: [],
      queryParams: [
        "collectionID",
        "collectionPath",
        "collectionSlugPath",
        "channel",
        "snapshotID"
      ],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  webhooks: {
    list: operation<"webhooks.list", Workspace>(request, {
      method: "get",
      path: "/webhooks",
      pathParams: [],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    create: operation<"webhooks.create", Workspace>(request, {
      method: "post",
      path: "/webhooks",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"webhooks.get", Workspace>(request, {
      method: "get",
      path: "/webhooks/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"webhooks.update", Workspace>(request, {
      method: "put",
      path: "/webhooks/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"webhooks.delete", Workspace>(request, {
      method: "delete",
      path: "/webhooks/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkSetEnabled: operation<"webhooks.bulkSetEnabled", Workspace>(request, {
      method: "post",
      path: "/webhooks/bulk/set-enabled",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkDelete: operation<"webhooks.bulkDelete", Workspace>(request, {
      method: "post",
      path: "/webhooks/bulk/delete",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    rotateSecret: operation<"webhooks.rotateSecret", Workspace>(request, {
      method: "post",
      path: "/webhooks/{id}/rotate-secret",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    sendTest: operation<"webhooks.sendTest", Workspace>(request, {
      method: "post",
      path: "/webhooks/{id}/test",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listDeliveries: operation<"webhooks.listDeliveries", Workspace>(request, {
      method: "get",
      path: "/webhooks/{id}/deliveries",
      pathParams: ["id"],
      queryParams: ["cursor", "limit", "type", "state", "createdAfter", "createdBefore"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getDelivery: operation<"webhooks.getDelivery", Workspace>(request, {
      method: "get",
      path: "/webhooks/{id}/deliveries/{deliveryID}",
      pathParams: ["id", "deliveryID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listRuns: operation<"webhooks.listRuns", Workspace>(request, {
      method: "get",
      path: "/webhooks/{id}/deliveries/{deliveryID}/runs",
      pathParams: ["id", "deliveryID"],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listAttempts: operation<"webhooks.listAttempts", Workspace>(request, {
      method: "get",
      path: "/webhooks/{id}/deliveries/{deliveryID}/runs/{runID}/attempts",
      pathParams: ["id", "deliveryID", "runID"],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    redeliver: operation<"webhooks.redeliver", Workspace>(request, {
      method: "post",
      path: "/webhooks/{id}/deliveries/{deliveryID}/redeliver",
      pathParams: ["id", "deliveryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkRedeliver: operation<"webhooks.bulkRedeliver", Workspace>(request, {
      method: "post",
      path: "/webhooks/{id}/deliveries/bulk/redeliver",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  roles: {
    list: operation<"roles.list", Workspace>(request, {
      method: "get",
      path: "/roles",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    create: operation<"roles.create", Workspace>(request, {
      method: "post",
      path: "/roles",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"roles.update", Workspace>(request, {
      method: "put",
      path: "/roles/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"roles.delete", Workspace>(request, {
      method: "delete",
      path: "/roles/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  search: {
    current: operation<"search.current", Workspace>(request, {
      method: "post",
      path: "/search/current",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    published: operation<"search.published", Workspace>(request, {
      method: "post",
      path: "/search/published",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    askCurrent: operation<"search.askCurrent", Workspace>(request, {
      method: "post",
      path: "/search/current/ask",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    askPublished: operation<"search.askPublished", Workspace>(request, {
      method: "post",
      path: "/search/published/ask",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    askCurrentStream: operation<"search.askCurrentStream", Workspace>(request, {
      streaming: true,
      method: "post",
      path: "/search/current/ask/stream",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    askPublishedStream: operation<"search.askPublishedStream", Workspace>(request, {
      streaming: true,
      method: "post",
      path: "/search/published/ask/stream",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  shares: {
    list: operation<"shares.list", Workspace>(request, {
      method: "get",
      path: "/entries/{entryID}/shares",
      pathParams: ["entryID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    invite: operation<"shares.invite", Workspace>(request, {
      method: "post",
      path: "/entries/{entryID}/shares",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listEntries: operation<"shares.listEntries", Workspace>(request, {
      method: "get",
      path: "/shares",
      pathParams: [],
      queryParams: ["cursor", "limit", "kind", "search"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listVisitors: operation<"shares.listVisitors", Workspace>(request, {
      method: "get",
      path: "/shares/visitors",
      pathParams: [],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    deleteMany: operation<"shares.deleteMany", Workspace>(request, {
      method: "post",
      path: "/shares/delete",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    createLink: operation<"shares.createLink", Workspace>(request, {
      method: "post",
      path: "/entries/{entryID}/shares/link",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"shares.update", Workspace>(request, {
      method: "patch",
      path: "/shares/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  schemas: {
    create: operation<"schemas.create", Workspace>(request, {
      method: "post",
      path: "/collections/{collectionID}/schema",
      pathParams: ["collectionID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    delete: operation<"schemas.delete", Workspace>(request, {
      method: "delete",
      path: "/schemas/{schemaID}",
      pathParams: ["schemaID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getRevision: operation<"schemas.getRevision", Workspace>(request, {
      method: "get",
      path: "/schema-revisions/{revisionID}",
      pathParams: ["revisionID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"schemas.get", Workspace>(request, {
      method: "get",
      path: "/schemas/collection",
      pathParams: [],
      queryParams: ["collectionID", "collectionPath", "collectionSlugPath"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    updateDraft: operation<"schemas.updateDraft", Workspace>(request, {
      method: "post",
      path: "/schemas/{schemaID}/draft",
      pathParams: ["schemaID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    apply: operation<"schemas.apply", Workspace>(request, {
      method: "post",
      path: "/schemas/{schemaID}/apply",
      pathParams: ["schemaID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  schemaMigrations: {
    listContentLossEntries: operation<"schemaMigrations.listContentLossEntries", Workspace>(
      request,
      {
        method: "get",
        path: "/schema-migrations/{id}/content-loss-entries",
        pathParams: ["id"],
        queryParams: ["cursor", "limit"],
        body: false,
        multipart: false,
        binary: false,
        anonymous: false
      }
    ),
    getActive: operation<"schemaMigrations.getActive", Workspace>(request, {
      method: "get",
      path: "/collections/{collectionID}/schema-migration",
      pathParams: ["collectionID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"schemaMigrations.get", Workspace>(request, {
      method: "get",
      path: "/schema-migrations/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  schemaVersions: {
    list: operation<"schemaVersions.list", Workspace>(request, {
      method: "get",
      path: "/schemas/{schemaID}/versions",
      pathParams: ["schemaID"],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"schemaVersions.get", Workspace>(request, {
      method: "get",
      path: "/schema-versions/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"schemaVersions.update", Workspace>(request, {
      method: "patch",
      path: "/schema-versions/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    revert: operation<"schemaVersions.revert", Workspace>(request, {
      method: "post",
      path: "/schema-versions/{id}/revert",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  memberships: {
    list: operation<"memberships.list", Workspace>(request, {
      method: "get",
      path: "/memberships",
      pathParams: [],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    invite: operation<"memberships.invite", Workspace>(request, {
      method: "post",
      path: "/memberships",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"memberships.update", Workspace>(request, {
      method: "patch",
      path: "/memberships/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    remove: operation<"memberships.remove", Workspace>(request, {
      method: "delete",
      path: "/memberships/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listAccess: operation<"memberships.listAccess", Workspace>(request, {
      method: "get",
      path: "/memberships/{id}/access",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    setAccess: operation<"memberships.setAccess", Workspace>(request, {
      method: "put",
      path: "/memberships/{id}/access",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listInvites: operation<"memberships.listInvites", Workspace>(request, {
      method: "get",
      path: "/memberships/invites",
      pathParams: [],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    resendInvite: operation<"memberships.resendInvite", Workspace>(request, {
      method: "post",
      path: "/memberships/invites/{id}/resend",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    revokeInvite: operation<"memberships.revokeInvite", Workspace>(request, {
      method: "delete",
      path: "/memberships/invites/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  notifications: {
    list: operation<"notifications.list", Workspace>(request, {
      method: "get",
      path: "/notifications",
      pathParams: [],
      queryParams: ["cursor", "limit", "unread"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    markRead: operation<"notifications.markRead", Workspace>(request, {
      method: "post",
      path: "/notifications/read",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  publishing: {
    setCollection: operation<"publishing.setCollection", Workspace>(request, {
      method: "put",
      path: "/publishing/collections/{collectionID}",
      pathParams: ["collectionID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    publishCollection: operation<"publishing.publishCollection", Workspace>(request, {
      method: "post",
      path: "/publishing/collections/{collectionID}",
      pathParams: ["collectionID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    unpublishCollection: operation<"publishing.unpublishCollection", Workspace>(request, {
      method: "delete",
      path: "/publishing/collections/{collectionID}",
      pathParams: ["collectionID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkSetCollections: operation<"publishing.bulkSetCollections", Workspace>(request, {
      method: "post",
      path: "/publishing/collections/bulk/set",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkPublishCollections: operation<"publishing.bulkPublishCollections", Workspace>(request, {
      method: "post",
      path: "/publishing/collections/bulk/publish",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkUnpublishCollections: operation<"publishing.bulkUnpublishCollections", Workspace>(request, {
      method: "post",
      path: "/publishing/collections/bulk/unpublish",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    publishEntry: operation<"publishing.publishEntry", Workspace>(request, {
      method: "post",
      path: "/publishing/entries/{entryID}",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    unpublishEntry: operation<"publishing.unpublishEntry", Workspace>(request, {
      method: "delete",
      path: "/publishing/entries/{entryID}",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkPublishEntries: operation<"publishing.bulkPublishEntries", Workspace>(request, {
      method: "post",
      path: "/publishing/entries/bulk/publish",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    bulkUnpublishEntries: operation<"publishing.bulkUnpublishEntries", Workspace>(request, {
      method: "post",
      path: "/publishing/entries/bulk/unpublish",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    revertChanges: operation<"publishing.revertChanges", Workspace>(request, {
      method: "post",
      path: "/publishing/changes/revert",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getEntryVersion: operation<"publishing.getEntryVersion", Workspace>(request, {
      method: "get",
      path: "/publishing/entries/{entryID}/version",
      pathParams: ["entryID"],
      queryParams: ["channel", "expectedSchemaHash", "snapshotID"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listEntryPublications: operation<"publishing.listEntryPublications", Workspace>(request, {
      method: "get",
      path: "/publishing/entries/{entryID}/publications",
      pathParams: ["entryID"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    listChannels: operation<"publishing.listChannels", Workspace>(request, {
      method: "get",
      path: "/publishing/channels",
      pathParams: [],
      queryParams: ["includeAssignmentCount"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    createChannel: operation<"publishing.createChannel", Workspace>(request, {
      method: "post",
      path: "/publishing/channels",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getChannelContent: operation<"publishing.getChannelContent", Workspace>(request, {
      method: "get",
      path: "/publishing/channels/{channel}/content",
      pathParams: ["channel"],
      queryParams: ["collectionID", "collectionPath", "collectionSlugPath"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    updateChannel: operation<"publishing.updateChannel", Workspace>(request, {
      method: "put",
      path: "/publishing/channels/{code}",
      pathParams: ["code"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    deleteChannel: operation<"publishing.deleteChannel", Workspace>(request, {
      method: "delete",
      path: "/publishing/channels/{code}",
      pathParams: ["code"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  workspaces: {
    list: operation<"workspaces.list", Workspace>(request, {
      method: "get",
      path: "/workspaces",
      pathParams: [],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  versions: {
    create: operation<"versions.create", Workspace>(request, {
      idempotent: true,
      method: "post",
      path: "/entries/{entryID}/versions",
      pathParams: ["entryID"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    list: operation<"versions.list", Workspace>(request, {
      method: "get",
      path: "/entries/{entryID}/versions",
      pathParams: ["entryID"],
      queryParams: ["cursor", "limit"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    get: operation<"versions.get", Workspace>(request, {
      method: "get",
      path: "/versions/{id}",
      pathParams: ["id"],
      queryParams: ["expectedSchemaHash", "contentFormat"],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    update: operation<"versions.update", Workspace>(request, {
      method: "patch",
      path: "/versions/{id}",
      pathParams: ["id"],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    revert: operation<"versions.revert", Workspace>(request, {
      method: "post",
      path: "/versions/{id}/revert",
      pathParams: ["id"],
      queryParams: [],
      body: false,
      multipart: false,
      binary: false,
      anonymous: false
    })
  },
  typeMetadata: {
    getCurrent: operation<"typeMetadata.getCurrent", Workspace>(request, {
      method: "post",
      path: "/type-metadata/current",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    }),
    getPublished: operation<"typeMetadata.getPublished", Workspace>(request, {
      method: "post",
      path: "/type-metadata/published",
      pathParams: [],
      queryParams: [],
      body: true,
      multipart: false,
      binary: false,
      anonymous: false
    })
  }
});

export { createResources };
export type { APIResources };
