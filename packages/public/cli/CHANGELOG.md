# Changelog

## 0.27.0

- `extensions build` and `dev` validate manifests with the `@andesine/extensions` 0.14.0 rules:
  `structure` on element views and their `children`.
- `andesine mcp`: the elements guide describes the `structure` of elements.
- The `pages init` template has a `Mermaid` component, which draws a Mermaid code block at build time.
- Declares its `@orpc/contract` dependency; without it, the CLI could fail to start.
- Uses `@andesine/sdk` 0.22.0 and `@andesine/converters` 0.12.2.

## 0.26.0

- `andesine mcp`: new `show_entry` tool shows an entry and its open suggestions in a read-only view,
  in AI apps that support MCP Apps.
- `andesine mcp`: the elements guide describes the values of icon props.
- New `api assets list-for-entry` and `api extensions list-views` commands.
- Uses `@andesine/sdk` 0.21.0.

## 0.25.0

- `andesine mcp`: `move` takes `before` or `after`, a sibling's ID or path, to set the order of
  entries and collections.
- `andesine mcp`: the tools that write MDX describe entry links and empty image blocks
  (`![alt]()`), for clients that cut the server's instructions.

## 0.24.0

- `andesine mcp`: `move`, `delete`, `publish` and `unpublish` take `targets`, a list of up to 100
  IDs or paths, instead of `target`.
- `andesine mcp`: `search` takes `filters` on properties, and works without a query. New
  `search_images`, `create_collection`, `update_comment`, `delete_comment`,
  `mark_notifications_read` and `get_settings_page` tools. `fetch` returns the agents' note about
  the entry.
- `andesine mcp`: new `get_publish_status` shows what isn't published as it is now, and
  `discard_changes` puts entries and collections back to what is published.
- `andesine mcp`: new `list_shares`, `share_entry` and `remove_share` tools, by link or email.
  They need the `sharing` permission. Existing connections that have it get them too, except with
  `--read-only`.
- `api trash restore` takes `--confirmed-data-loss`, for a restore that starts a schema migration.
- Uses `@andesine/sdk` 0.20.0.

## 0.23.0

- New `api trash list`, `api trash get-entry`, `api trash restore` and `api trash delete` commands.
  `api entries list` and `api collections list` take `--include-hidden`; `api entries create`
  takes `--template-id`.
- `andesine mcp`: `get_tree` shows the hidden built-ins (`.Agent`, `.Templates`, `.Trash`) and
  lists `/.Trash` with old paths. `move` restores a trash item; `delete` of a `/.Trash/<old path>`
  or `/.Trash/<ID>` target removes it for good, and a bare ID is never removed for good.
  `create_entry` takes `template`, an ID or a path in `/.Templates`. Agents are told to read and
  keep the `.Agent` notes current. `publish` takes `enable`, which turns on publishing for the
  collection first.

## 0.22.0

- `extensions build` and `dev`: `dark:` classes and the `base-*` dark palette follow the theme
  that people choose in Andesine (System, Light, or Dark), not only the system's dark mode.
  Rebuild and publish a new version for extensions to follow the theme.

## 0.21.0

- New `api notifications list` and `api notifications mark-read` commands, for signed-in people.
  `--read false` marks notifications as unread; `list --unread false` lists read ones.
- Comment mentions are inline: `@[ms_...]` in `--content`. `--mention-ids` is gone.
- New `people` schema property type, with `multiple` for a list of people.
- `andesine mcp`: `add_comment` and `suggest_edit` take mentions inline in `content` as
  `@[email]` or `@[ms_...]`, instead of `mentions`. New read-only `list_notifications` tool, for
  OAuth sessions. MDX supports `<Mention id="ms_..." />`.

## 0.20.0

- `extensions build` and `dev` support dark mode in extension styles: `base-*` colors (`base-0` to
  `base-1000`) follow the app's light and dark palette, and `dark:` classes apply when the system
  uses dark mode.
- The `pages init` template follows the system's dark mode: its colors use the `base-*` scale, and
  code blocks use GitHub Dark.

## 0.19.0

- `api assets get` takes `--url-expires-in`: the seconds its file URLs stay valid, from 60 (the default) to 3600.

## 0.18.1

- `extensions init` shows pnpm commands in its next steps, and the extension template uses pnpm.
  The extensions registry installs only with pnpm and needs a `pnpm-lock.yaml`.

## 0.18.0

- Guests: `api memberships invite` takes `--kind guest` with `--collections` instead of
  `--role-id`. Members can also get restricted `--collections`. `api memberships update` takes
  `--kind` to switch between member and guest and `--active` to deactivate or reactivate a guest.
- New `api memberships list-access` and `api memberships set-access` commands read and replace a
  guest's collections.
- `api memberships list` output has `kind`, and `lastActiveAt`, `deactivatedAt` and
  `accessRequestedAt` for guests. Guests' own requests get no `kind` or `roleID`.
- `andesine mcp` `list_members` works with OAuth sessions, and marks guests with the role Guest.
- `andesine mcp` `add_comment` and `suggest_edit` take membership IDs (`ms_...`) in `mentions` too,
  for guests, who see no emails.
- `api publishing get-channel-content` also takes a collection inside a publishing root's tree.
- `extensions build` and `dev` validate manifests with the `@andesine/extensions` 0.13.0 rules:
  `guests` on block actions, right panels and pages.
- Requires `@andesine/sdk` 0.16.0.

## 0.17.0

- `api shares` commands share one entry outside the workspace: `create-link`, `invite`, `list`
  (one entry), `list-entries` (shared entries, by page), `list-visitors`
  (email addresses entries are shared with), `update`, and `delete-many`. They need the new
  `sharing` key permission with `read:entries`. Giving `comment` access also needs the permission
  to comment on the entry.
- A workspace's sharing settings can turn link or email sharing off, which pauses those shares,
  and limit how long new or changed shares last; `create-link` and `invite` fail with `FORBIDDEN`
  for a kind that is turned off, and expiries are shortened to the limit.
- `api comments` output has `visitor` for comments by people an entry is shared with.
- Requires `@andesine/sdk` 0.15.0.

## 0.16.0

- `api comments` commands, except `list`, `resolve`, `apply`, and `set-applied`, need the new
  `comments` key permission with `read:entries`; `entries` includes both.
- `andesine mcp` lists `add_comment` and `suggest_edit` for keys with the `comments` permission.
- Requires `@andesine/sdk` 0.14.0.

## 0.15.0

- `api memberships invite --link` creates a single-use invite link instead of an email
  invitation. Use exactly one of `--email` or `--link`.
- `api webhooks` scopes can select restricted collections without `restricted-content`; nested
  restricted collections need their own selection.
- Requires `@andesine/sdk` 0.13.0.

## 0.14.0

- `api comments` commands for comment threads: list, create, reply, update, delete, resolve, and
  suggest, update, apply and mark applied suggestions.
- `andesine mcp` has comment tools: `list_comments`, `add_comment` (mentions by member email),
  `suggest_edit`, `resolve_comment`, `apply_suggestion`, and `list_members`. `suggest_edit` adds
  to your own open suggestion on the same blocks while it has no note or replies.
- Requires `@andesine/sdk` 0.12.0.

## 0.13.0

- New Pages projects use `@andesine/ui` 0.12.0: a URL hash scrolls to its section on page load.
- In the Pages template, paragraphs at the start and end of table cells have no outer margin.

## 0.12.0

- New Pages projects use `@andesine/pages` 0.12.0, with WebMCP tools for browser agents.

## 0.11.0

- The `api` commands use the current API spec: updated summaries and descriptions, and ID
  patterns and URL formats are checked by the API instead of the CLI.
- Requires `@andesine/sdk` 0.11.0.

## 0.9.0

- **Breaking:** `ANDESINE_API_KEY` is sent to a `baseURL` from `andesine.json` only when it is the
  default root, or `--base-url`, `ANDESINE_BASE_URL`, or the selected profile names the same root.
  Before, a project file could send the key to any server.
- `@modelcontextprotocol/sdk` 1.32.2: OAuth credentials and redirects stay with the expected
  server, and other security fixes. `zod` 4.6.7.
- `publishing revert-changes` requires the `entries` permission, as the API does.

## 0.8.1

- `auth logout` removes the profile with its credentials, so a login can reuse the profile's name
  for another instance; it also removes a profile that has no saved login.
- The bundle no longer imports `@orpc/contract`, which isn't a dependency of the CLI; the CLI
  stopped with `ERR_MODULE_NOT_FOUND` without it.

## 0.8.0

- `auth login` checks the profile's workspace against the account's workspaces. A saved workspace
  that the account can't use, e.g. after a reset of the instance, gives way to the account's only
  workspace, or is removed with a warning; one given for the login, e.g. with `--workspace`, must
  be available. `auth status` warns about a selected workspace that the account can't use.
- `extensions dev` watches the project with one recursive watch on macOS and Windows, starts
  watching before the first build, so that changes during it rebuild, and, when the system
  refuses file watches (`EMFILE`), retries and then checks the files for changes every second.
- `extensions build` validates `accepts` on element views and their children.
- `andesine mcp` has the resource `andesine://guide/elements`: the workspace's custom elements,
  how to write them, their props, and the blocks their content accepts; the MDX guide and the
  workspace overview link to it.
- `extensions build` reads element views' `children` (their icons); children have no entries.
- `extensions build` bundles the views and icons of `pages`.
- The extension template's backend uses port 8787, so it doesn't clash with the Andesine web
  app's dev server on port 3000.
- Validate the new element view fields `content`, `props`, and the descendants' `name`,
  `description`, and `icon`; `extensions build` generates the descendants' icons.
- `extensions dev` doesn't watch `node_modules`, `dist`, or dot folders (such as `.wrangler`),
  and stops with an error when it can't watch the project, in place of exiting silently.

## 0.7.0

- Add `andesine mcp`: an MCP server over stdio for AI agents, with `--read-only`. Its
  `upload_image` tool uploads local images for entries. It also has resources (entries,
  published content, collection schemas, a workspace overview, and an MDX guide, with path
  completion) and prompts (`draft-entry`, `update-docs`, `review-entry`, `answer`,
  `release-notes`, and `reorganize`).
- `andesine init` sets up type generation, the MCP server, or both. `--mcp` adds the
  MCP server to `.mcp.json` and to the Cursor, Gemini CLI, and Codex files of the
  project; `--types` and `--no-types` select type generation. An interactive init asks
  what to set up.
- `andesine mcp` stops with an error when no workspace is selected.
- Add `mcpName` (`app.andesine/andesine`) for the official MCP Registry.
- Add the `entries move`, `entries bulk-update`, `entries bulk-move`, `collections move`, and
  `publishing update-channel` commands. `versions create` takes an optional
  `document`. `entries update` takes `document`, `expectedHash`, and `version`, and prints the
  new hash. `entries create` takes an optional `document`. Content reads take `--content-format mdx`
  (or `blocks` for entries), and content writes take `--mdx`. `entries update` takes
  `--operations`, and `entries create` takes `--fields`. The `assets attach` command is removed;
  content writes attach the images they reference. `entries create` takes `--path`; target collections also take
  `--collection-path`, `--collection-slug-path`, and the `--parent-*` and `--new-parent-*`
  forms; and renames
  and moves take `--expected-name`, `--expected-collection-id`, and `--expected-parent-id`.

## 0.6.0

- Validate extension manifests with the 0.6.0 rules: `settingsSections` is no longer
  accepted, and element views accept a `description` and an `icon`, whose CSS
  `extensions build` generates with the other manifest icons.
- Update the `extensions init` template: block action samples without UI (“Shout”), with a
  `Menu` (“Count words”), and with a `Dialog` (“Wrap in Note”); a “More” menu and an “About”
  dialog in the panel sample; a description and an icon for the Note view; and a local setup
  guide in its README. The bookmarks panel and the About settings section samples, and the
  declared request URL, are removed.
- Simplify the buttons of the `pages init` template: one `variant` (`primary`, `secondary`, or
  `ghost`) replaces `variant` and `color`, and buttons default to the small size.

## 0.5.0

- Accept the `extensions` role permission (manage workspace extensions) in role commands.
- Add `andesine extensions init [directory]`, which creates an extension with a backend
  from the template of the same release and generates its first backend key.
- Add `andesine extensions build`: manifest validation with the registry rules, the
  frontend bundle with the generated `startExtension` call, view and icon CSS, and
  `dist/extension.json` with the artifact digests and sizes.
- Add `andesine extensions keys generate`, `check`, and `revoke`. Private keys stay in
  `.andesine/keys` and are never uploaded.
- Leave extension-only API operations (which need extension JWTs) out of the generated
  command bindings.
- Add `andesine extensions dev`, which runs an extension on a local instance for the
  signed-in member: it uploads each build with a development key, reloads it on changes,
  writes the key and the instance URL to the backend's `.env`, and stops it on exit
  (`--remove` uninstalls it; `--backend <url>` points it at a local backend). It refuses hosts
  that are not local.
- Add `andesine extensions test-event <webhook> <type>` for sample events to the
  development extension's webhooks.
- Add `andesine extensions registry check` and `registry build` for extension registry CI:
  validation with the instance rules, new versions without overwriting published ones, and
  the registry index.

## 0.4.0

- Add `andesine pages init [directory]`, which creates an Andesine Pages site from
  the template of the same release in a new or empty directory (default `docs`).
- Depend on `@andesine/sdk` 0.4.0. Align the version with the other Andesine
  packages.

## 0.3.0

- Add generated webhook commands for management (including bulk enable/disable and
  delete), delivery history, signed tests, and single or bulk replay.

## 0.2.0

- Add slug-path API flags, collection selection, and generated type bindings.

## 0.1.0

- Add `types generate`, read-only `--check`, foreground `--watch`, atomic output
  replacement, and optional first generation through `init --generate`.
- Add the pure content type generator with workspace maps, collection/revision
  types, property and fragment constraints, and optional entry/tree declarations.
- Expose current and published type metadata through generated API commands.
- Add generated public API commands with SDK transport, JSON/file input, binary
  output, snapshot-aware pagination, SSE output, and shared CLI progress visuals.
- Add guided and non-interactive project initialization with public API validation,
  configuration previews, and safe updates to existing files.
- Add the CLI foundation, project configuration, and package build.
- Add device login, online authentication status, logout, OS credential storage,
  explicit private-file storage, and coordinated OAuth refresh.
- Add formatted authentication panels and progress spinners, with plain output
  for non-interactive use and unchanged JSON results on stdout.
