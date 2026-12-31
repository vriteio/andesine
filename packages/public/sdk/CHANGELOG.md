# Changelog

## 0.22.0

- `extensions.listElements` returns `structure`: all blocks of an element's content, in order.

## 0.21.0

- New `assets.listForEntry`: the display file URL of each ready image in an entry's content.
- New `extensions.listViews`: the workspace's active extensions, with their files and non-secret
  configuration, for read-only pages that draw their element views.
- `instance.get` returns `imageOrigin` and `extensionOrigin`, e.g. for a Content Security Policy.

## 0.20.0

- `trash.restore` takes `confirmedDataLoss`. When the schema changed since the delete, a restore can
  start a schema migration, which needs it.
- Shares have `paused`: the share doesn't work, as the workspace turned off shares of its kind.
- Ask AI: complete answers, and the `completed` event of streams, have only the sources that the
  answer cites. The `sources` event still has all sources that the answer can use.
- Ande, the workspace's assistant: workspaces have `assistant` (`memberID`, `configured`,
  `enabled`). Comments have `onBehalfOfID` (the member who asked Ande), `private` (only you can see
  the comment) and `proposal` (changes that Ande proposes).

## 0.19.0

- Trash: deleted entries and collections stay in `.Trash` for 30 days. New `trash.list` (newest
  first, with old paths), `trash.getEntry` (a deleted entry's content, read-only),
  `trash.restore` (back to the old place, or the top level when it's gone; a taken name gets a
  number) and `trash.delete` (removes items for good; `CONFLICT` while a published version still
  has them).
- Hidden built-in collections: every workspace has `.Agent` (notes for agents), `.Templates` and
  `.Trash` at the root. They are never published, can't be renamed, moved, deleted or given a
  schema, and nothing moves into or out of them. Collections have `hidden`.
  `collections.list` and `entries.list` leave them out unless `includeHidden: true`, or the
  request is scoped to a collection inside one; search leaves them out unless scoped to one.
- `entries.create` takes `templateID`: an entry to copy, usually from `.Templates`, fitted to the
  target collection's schema. It can't be combined with `mdx` or `document`.
- Links to `.Agent` and `.Templates` entries are refused, except between `.Agent` entries.
- `collections.move` `index` counts only visible collections; the built-ins aren't counted.
- Workspaces have `onboardingPending`, set while the welcome page adds the first content.

## 0.18.0

- Notifications: new `notifications.list` (newest first, `unread: true` or `false` filter, `unreadCount`) and
  `notifications.markRead` (given IDs, a comment thread's, or all; `read: false` marks as unread). They are for signed-in people
  (OAuth and CLI sign-in); API keys get `FORBIDDEN`. People get notifications for mentions,
  replies in their threads, their resolved or reopened threads, their applied or rejected
  suggestions, and being added to a people property.
- Comment mentions are inline: `@[ms_...]` in `content` mentions a member or guest who can read
  the entry. `mentionIDs` is no longer an input of `comments.createThread`, `reply`, `update` and
  `suggest`; comments still return it, from the text.
- New `people` schema property type: membership IDs (`ms_...`), one by default, or a list with
  `multiple: true`. `SchemaProperty` has `multiple`.
- Entry content has mention nodes (`<Mention id="ms_..." />` in MDX). Published content has the
  person's name as text instead.

## 0.17.0

- `assets.get` takes `urlExpiresIn`: the seconds its file URLs stay valid, from 60 (the default) to 3600.

## 0.16.0

- Guests: people outside the team with access to selected collections only, one guest seat each
  while active. Only their roles' content and comments permissions apply: no creating, moving,
  deleting or publishing entries.
- `Membership.kind` is `member` or `guest`. `memberships.list` also returns `lastActiveAt`,
  `deactivatedAt` and `accessRequestedAt` for guests, and guests' `roleName` and `admin` are
  unset. `profile.email`, `roleID` and `kind` are optional, as guests' own requests don't get
  emails, roles or kinds.
- `memberships.invite` takes `kind: "guest"` with `collections` (`{ collectionID, roleID }`)
  instead of `roleID`. Members still need `roleID`, and can also get restricted `collections`.
  Guests need the Pro plan.
- `memberships.update` takes `kind` to switch between member and guest (to member needs
  `roleID` and removes the guest's collection grants), and `active` to deactivate (`false`) or
  reactivate (`true`) a guest. `roleID` is optional.
- New `memberships.listAccess` and `memberships.setAccess` read and replace the collections
  granted directly to a guest, or the restricted collections granted to a member. They list and
  change only collections you can access. A guest's restricted collection doesn't include the
  collections inside it.
- `memberships.list` works with MCP OAuth tokens.
- Paths in guests' results (`entries`, `collections`, `search`, entry links) start at their
  granted collections, without the names of collections they can't see. Two granted collections
  with the same name give `CONFLICT` for paths; use IDs then.
- `extensions.verifySession` returns `member.guest`.
- `Invite.kind` is `member` or `guest`; invites from `memberships.listInvites` have `collections`,
  and `inviteLink` only for admins and the invite's creator.
- `workspaces.list` items have `guest`, and `accessPaused` and `accessRequested` for deactivated
  guests who need approval to come back.
- `publishing.getChannelContent` also takes a collection inside a publishing root's tree, and lists
  that root. Guests can call it; collections you can't access give `NOT_FOUND`. Results and
  publishing status don't return IDs of collections you can't access.

## 0.15.0

- `shares` methods share one entry outside the workspace: `createLink` (a link anyone can open,
  or a new one in its place), `invite` (one person by email), `list` (an entry's shares, with their
  `visitors` count), `listEntries` (the entries you can share that have shares, by page, with
  `kind` and `search` filters), `listVisitors` (the email addresses entries are shared with, by
  page, with their share IDs), `update`, and `deleteMany`. A share gives `view` or
  `comment` access (comment includes suggestions) and can expire (`expiresAt`). They need the new
  `sharing` key permission with `read:entries`; `entries` doesn't include it. Giving `comment`
  access also needs the permission to comment on the entry.
- A workspace's sharing settings can turn link or email sharing off, which pauses those shares,
  and limit how long new or changed shares last; `createLink` and `invite` fail with `FORBIDDEN`
  for a kind that is turned off, and expiries are shortened to the limit.
- Comments and threads have `visitor` (`{ id, name }`, `name` null for anonymous visitors) when a
  person an entry is shared with wrote them; `authorID` is null then.

## 0.14.0

- New `comments` key permission: comment, reply, and suggest edits without editing entries,
  together with `read:entries`. `entries` includes both. Resolving and applying still need
  `entries`.

## 0.13.0

- `memberships.invite` can create a single-use link instead of an email invitation: pass
  `link: true` in place of `email`. Anyone signed in can accept the link once; it returns
  `emailDelivery: "manual"`. Pass exactly one of `email` or `link`.
- `Invite.email` is optional: invitations from links have no email.
- Invitations and resends are limited to 100 per workspace per hour; more return
  `TOO_MANY_REQUESTS` with `retryAfterSeconds`.
- Secret API keys can access restricted collections: the new `read:restricted_collections` key
  permission covers all of them, or the key's restricted collections (set in the app) cover
  their subcollections. Nested restricted collections need their own entry, as for members.
- Webhook scopes can select restricted collections without `restrictedContent`; nested restricted
  collections need their own selection. `restrictedContent` still includes all of them.

## 0.12.0

- `comments` methods for comment threads on entries: `list` (paginated), `createThread`, `reply`,
  `update`, `delete`, `resolve`, `suggest`, `updateSuggestion`, `apply`, and `setApplied`. A
  thread covers an entry, a block, or text found by its `quote` (with an optional `blockID` or
  `offset`). Threads report their `status` (`active`, `outdated`, or `orphaned`) and the current
  `text`. A list page can have fewer threads than `limit`; follow `nextCursor`.
- A suggestion replaces or inserts blocks, or sets a new entry title. `apply` writes it into the
  entry and keeps edits made since; it fails only when both change the same words, attributes
  or blocks. `setApplied` marks a suggestion that an editor applied itself, or reopens it.
- `suggest` adds to your own open suggestion on the same blocks while it has no note or replies,
  and returns that thread.
- Suggestions that no longer apply are resolved (`autoResolved`) and reopen once they apply
  again. `updateSuggestion` reopens them too; `resolve` can't.
- Webhook events for comments: `comment.created`, `comment.updated`, `comment.deleted`,
  `comment.thread_resolved` (with a `reason`: `resolved`, `suggestion_applied`, or
  `suggestion_outdated`), and `comment.thread_reopened`.
- Roles can have the `comments` permission, to comment without editing content.

## 0.11.0

- The Ask AI methods state the current cost: 10 AI credits per answer.
- The bundled OpenAPI spec has an SDK code sample (`x-codeSamples`) for each operation with an
  example, so API references built from it show an SDK tab.

## 0.9.0

- `schemas.updateDraft` replaces the fields of a schema draft; people editing the draft see the
  change live. It takes the draft hash from `schemas.get` and fails if the draft changed since.
- `schemas.apply` takes an optional `definition` to apply in place of the draft; the draft is
  replaced only if the apply succeeds.
- Workspaces have `exampleCollectionID`, the collection with the example content.
- **Breaking:** `publishing.revertChanges` requires the `entries` permission in addition to
  `read:publishing`; a read-only key can no longer revert drafts.
- The README describes Pro usage as a pool shared across the workspace: each seat adds 150,000
  API calls and 15,000 AI credits. An AI answer uses 10 credits.

## 0.8.0

- `collections.get` returns one collection by `collectionID`, `collectionPath`, or
  `collectionSlugPath`, with its name, path, and ancestors (`read:collections`).
- `extensions.listElements` lists the custom elements of the workspace's active extensions (e.g.
  Tabs): their props, whether they have content, the blocks their content accepts, and the
  elements that belong inside them (`read:entries`).
- `extensions.getSelf` and `extensions.verifySession` return `workspacePlan`, the workspace's
  effective plan (`pro` on instances without billing), so extensions can offer plan features.
- Extension-managed publishable keys: `extensions.listSelfPublishableKeys`,
  `createSelfPublishableKey`, `updateSelfPublishableKey`, and `deleteSelfPublishableKey`, for
  extensions with the `publishable-keys` permission. The keys read published content of their
  collections (and ask for AI answers with `answers` and the extension's `ai-answers` permission),
  in their origins. Members can only delete them. They stop while the extension is disabled or
  revoked; losing `publishable-keys` or `read:publishing`, or uninstalling, deletes them, and
  losing `ai-answers` removes it.
- Keys have `extensionID`: the extension that manages the key, or `null`.
- `extensions.verifySession` takes optional `checks` (`{ collectionID, actions }`, up to 10) and
  returns `checks` with `allowed` and the `denied` actions. An action is allowed when the
  member can take it and the extension can read the collection, restricted collections included.
- `createExtensionBackend().verifySession(headers, { checks })` passes the checks; the results
  are in `session.checks`.

## 0.7.0

- `auth.getIdentity` returns `client` (ID and registered name) for OAuth access tokens.
- Webhook events have an `actor`: the member, API key, extension, or app (OAuth client ID and
  registered name, with the member) that made the change, or `null` for changes by Andesine.
- OAuth for MCP clients: the authorization server supports the authorization code flow with
  PKCE and dynamic client registration, with the scopes `andesine:read` and `andesine:write`.
  `auth.getIdentity` returns `scopes` and `workspaceID` for such tokens.
- `auth.getIdentity` returns the `permissions` of an API key, and `instance.get` returns
  `appURL`, the web app URL (entries open at `{appURL}/{workspaceID}/{entryID}`).
- `versions.create` takes an optional `document`: ProseMirror JSON checked against the editor
  and the entry's collection schema. The version has the new reason `import`, and the
  current content does not change.
- `entries.get` returns `hash`, the hash of the current content, comparable to version hashes.
- Add `entries.move` and `collections.move` (API key permissions `entries` and
  `collections`). Without `order`, a moved entry keeps its position in the same collection
  and goes last in a new one.
- `entries.update` replaces the content with `document` and `expectedHash`, the hash of the
  content it replaces. Only the changed blocks change, so live edits elsewhere are kept. A
  different current hash returns the new error `CONTENT_HASH_MISMATCH` (409) with the current
  `hash`. Current content without a version is first saved as an `auto` version, and `version`
  also saves the new content as a `manual` version. Use `name` or `document`, not both. The
  result is `{ hash, version }`; before, it was empty.
- `entries.create` takes an optional `document` in place of `name`; its title sets the name.
- MDX content: `entries.get`, `versions.get`, and `content.get` take `contentFormat: "mdx"`
  and then also return the content as MDX in `mdx`: the title as H1, properties as
  `<Property name value />` elements in their position, fragments as `<Fragment name>`
  elements, and images as `asset:<assetID>` references (delivery URLs in published content).
  `entries.create`, `entries.update`, and `versions.create` take `mdx` in place of `document`;
  frontmatter properties are also read. Fields match by name or key. Node IDs and attributes
  that MDX doesn't hold are kept from the current content. Invalid MDX returns the new error
  `CONTENT_FORMAT_INVALID` (400) with the line and column.
- `Fragment` and `Property` are reserved element names; content writes with them return
  `CONTENT_SCHEMA_INVALID`.
- `entries.update` takes `operations`, applied in order with all or none applied:
  `replaceText` (`find` must occur once in one block's MDX), `replaceBlock`, `insertBlocks`
  (`before`, `after`, or `position` with an optional `fragment`), `deleteBlocks`, and `setField`
  (a property value, or MDX for a fragment). Anchors come from `entries.get` with
  `contentFormat: "blocks"`, which returns the blocks with IDs, fragment keys, and MDX.
  `expectedHash` is optional with operations; `name` can be combined with them. A missing or
  ambiguous anchor returns the new error `CONTENT_OPERATION_INVALID` (409) with the operation
  `index` and `reason`.
- Internal links: link marks can point to entries with `entry:<entryID>`, and an optional
  `#anchor`. Content writes also accept `entry:<path>` (a path or slug path) and store the entry
  ID; a link to a missing entry returns the new error `CONTENT_LINK_INVALID` (409).
  `entries.get` and `versions.get` return `references`: the path, slug path, title, and
  collection of each linked entry, or `available: false` for deleted and unreadable entries.
  MDX and blocks show links by slug path. Published content resolves links to the entry's slug
  path in the snapshot, and removes links to entries that aren't published (the text stays).
- Images follow content: content writes attach the `asset:<assetID>` images they newly
  reference (the caller must be able to read each image and update the entry), so
  `assets.attach` is no longer part of the public API. `entries.update` and `versions.create`
  also import image URLs in MDX and wait until the images are ready; an image that fails or is
  still processing returns the new error `CONTENT_IMAGE_UNAVAILABLE` (409). `entries.create`
  accepts only `asset:` images. To remove an image, remove it from the content.
- `entries.create` takes `path`: a full name path. Missing parent collections are created with
  exact names; a name already used at the path returns `CONTENT_NAME_CONFLICT`.
- Target collections by path: `entries.create` and `entries.move` take `collectionPath` or
  `collectionSlugPath` in place of `collectionID`, `collections.create` takes `parentPath` or
  `parentSlugPath`, `collections.move` takes `newParentPath` or `newParentSlugPath` (`/` is the
  top level), and `publishing.getChannelContent` takes `collectionPath` or `collectionSlugPath`.
  These select existing collections only.
- Preconditions: `expectedName` on `entries.update` and `collections.update`,
  `expectedCollectionID` on `entries.move`, and `expectedParentID` on `collections.move`. A
  different current value returns the new error `CONTENT_PRECONDITION_FAILED` (409) with the
  current value.
- `Idempotency-Key` header on `entries.create`, `entries.update`, and `versions.create`: a
  repeated request returns the first result for 24 hours (with `Idempotent-Replayed: true`).
  The same key with a different body returns `IDEMPOTENCY_KEY_REUSED` (422), and a repeat while
  the first request runs returns `IDEMPOTENCY_KEY_IN_PROGRESS` (409). The SDK sends a generated
  key for these operations unless `headers` has one, and `retries` now also applies to them, including a retry that
  arrives while the first attempt still runs (`IDEMPOTENCY_KEY_IN_PROGRESS`, with
  `Retry-After: 1`).
- Add `entries.bulkUpdate`: the items of `entries.update` for many entries in one call (a name
  without content is written as the title). All items are checked before any content changes,
  and all or none apply; errors name the failing item. Supports `Idempotency-Key`.
- Add `entries.bulkMove`: the items of `entries.move` in one call, all or none. Moves that need a
  schema migration aren't supported; use `entries.move` for them.
- Add `publishing.updateChannel`: renames a channel; its code doesn't change.
- `entries.create` takes `fields`: property values and fragment MDX by field name or key.
- `entries.get` returns the content of a document that is open in the editor, including edits
  that aren't saved yet, so its `hash` matches what content writes compare against.

## 0.6.0

- No changes; versioned with the other public Andesine packages.

## 0.5.0

- Add the extension API operations `extensions.getSelf`,
  `extensions.verifySession`, `extensions.listInstallations`,
  `extensions.getSelfConfiguration`, and the storage operations
  `extensions.getSelfStorageEntry`, `extensions.setSelfStorageEntry`,
  `extensions.deleteSelfStorageEntry`, and `extensions.listSelfStorageEntries`. They use an
  extension JWT (`extensionToken` security scheme), not an API key.
- Add `@andesine/sdk/extensions` for extension backends: `createExtensionBackend`
  signs and caches extension JWTs (EdDSA or ES256 private JWK with `kid`),
  `createClient(instance, extensionID?)` returns API clients for an installation
  or app-level calls, and `verifySession(headers)` verifies a frontend session
  token. `receive(body)` handles an extension webhook notification and
  fetches its delivery (`extensions.getSelfDelivery`). Only the configured
  `trustedInstances` are accepted.
- Add the `extensions` role permission (manage workspace extensions) to the role types.

## 0.4.0

- Document the limits: per-minute rate limits, the monthly API call and AI credit
  meters, the Pro spending limit, the `X-RateLimit-*`, `X-API-Usage*`, and
  `X-AI-Credits*` headers, and the new `limit` field of `TOO_MANY_REQUESTS` error
  data (`rate`, `api-calls`, `ai-credits`, or `spending`). `X-RateLimit-*` now
  describes the rate limit, not the monthly usage.

- Document publishable keys (`adn_pk_...`) for browser use: published content
  reads, search, and answers from the key's collections and origins, and server
  reads without an `Origin`, e.g. site builds.

## 0.3.0

- Add generated webhook methods for management (including bulk enable/disable and
  delete), delivery history, signed tests, and single or bulk replay, plus public
  webhook event types.
- Add the isolated `@andesine/sdk/webhooks` verifier with raw-body authentication,
  timestamp and schema checks, plus receiver and durable deduplication examples.

## 0.2.0

- Add derived `slugPath` selectors and responses, slug-based sibling uniqueness,
  slug-aware workspace maps, and slug URLs by default in `toContentURL`.

- Add type-only workspace maps through `createClient<Workspace>()`, with selector-aware
  content types, revision unions, optional entry/tree bindings, and typed content helpers.
- Add bulk current/published type metadata with effective schema revisions,
  optional entries/tree, consistent source reads, and stable fingerprints.
- Explicit OAuth access tokens without API-key environment fallback, plus credential identity and user workspace discovery.

## 0.1.0

- Initial public TypeScript client generated from the Andesine OpenAPI document.
- Generated public schema and operation types, with direct and `Andesine` imports.
- Configurable base URL, authentication, Fetch implementation, timeouts, and cancellation.
- Typed errors, full-response mode, snapshots, pagination, and optional read retries.
- Publishing snapshot preconditions, bounded bulk inputs, and authenticated instance limits.
- Paginated members, invitations, migration content-loss entries, and published content listings.
- Resumable item and page iterators with snapshot metadata available on pages.
- Recorded schema metadata and exact revision reads, expected schema hashes, and structured schema validation errors.
- Shared sibling names, creation suffixes, and typed name-conflict errors for rename and restore operations.
- ID-or-path reads, collection path scopes, canonical paths, and a virtual published root tree.
- Snapshot-based path resolution and typed publication name-conflict errors.
- Read selectors use query parameters on fixed GET routes; collection lists use `collectionID` or `collectionPath` instead of `ancestorID`.
- Published entry lists support property filters, descendant scopes, and optional full content with input-dependent response types.
- Nested query filters use indexed bracket encoding compatible with the API.
- `toStructuredContent` unwraps property values and fragment content while preserving metadata and empty values.
- Canonical search paths and heading anchors, with required snapshot and version metadata on published results.
- Public complete AI answers with explicit key permissions, typed sources and history, and instance capability flags.
- Typed SSE answer methods, cancellation through consumption, stream errors, and optional `streaming` response/reader helpers.
