# Changelog

## 0.12.2

- Uses `hast-util-from-html` 2.1.0.
- HTML headings with an invalid level become `h1`, and other levels are rounded.

## 0.12.1

- No changes; released with `@andesine/sdk` 0.19.0.

## 0.12.0

- Mentions: the `mention` node converts to and from `<Mention id="..." />` inside MDX
  paragraphs, with their marks. Mentions alone on a line stay in their paragraph.
- Markdown, Markdoc, and plain text export mentions as `@[ms_...]`; HTML converts them to and
  from `<span data-type="mention" data-id="...">@</span>`.
- New `people` property type; an array value on import sets `multiple`.

## 0.11.0

- No changes; versioned with the other public Andesine packages.

## 0.9.1

- No changes; versioned with the other public Andesine packages.

## 0.9.0

- Images without an asset are placeholders. They export with an empty URL (`![alt]()` in
  Markdown, MDX, and Markdoc; `src=""` in HTML), and an empty URL imports as an image without an
  asset. Neither `imageURL` nor `imageAssetID` is called for them; before, both conversions threw.

## 0.8.1

- MDX elements that stand alone, with nothing but other elements and whitespace on their lines,
  import as blocks, e.g. one-line `<Step title="...">...</Step>`s in `<Steps>`. Their content
  becomes a paragraph. Elements between text still need a custom handler.

## 0.8.0

- Code blocks keep an optional `title`: a fence's `title="..."` meta in Markdown and MDX, a
  `{% title="..." %}` annotation in Markdoc, and `data-title` on the `<pre>` in HTML. A titled
  Markdown block without a language is written as `text`. `readCodeTitle` and `formatCodeMeta`
  read and write the meta.

## 0.7.0

- Add the `properties: { as: "element", name }` mapping: each property becomes a self-closing
  element in its position, with `name`, `value`, and `type` when the value doesn't show it.
  Imports with a property mapping read both frontmatter and matching elements.

## 0.6.0

- No changes; versioned with the other public Andesine packages.

## 0.4.0

- Align the version with the other Andesine packages. No functional changes.

## 0.1.0

- Async Markdown, MDX, Markdoc, and HTML conversion, plus plain-text output.
- Configurable title, property, and fragment mappings.
- Async exact and wildcard handlers, native AST access, and a custom format adapter interface.
- Published-content image URL helpers with explicit variant selection and async callbacks, without network access or an SDK dependency.
- Shared heading anchors, HTML heading IDs, AST metadata, and `context.anchor` for custom renderers.
