---
title: Headless CMS — Andesine
description: Manage blogs, changelogs, and in-app content with schemas and properties, and deliver it through the content API.
---

# Headless CMS

Content shaped to your schema. Blogs, changelogs, and in-app content, written in an editor and delivered through the API.

## Structured from the start

Fields your apps can count on.

- Status (select): Published
- Release date (date): 2026-12-09
- Tags (multi-select): Product, News

Define fields once, and every entry in the collection gets them.

## Delivered anywhere

Your content, in your stack.

```ts
import { createClient } from "@andesine/sdk";

const client = createClient({ apiKey: process.env.ANDESINE_API_KEY });
const post = await client.content.get({ path: "/Blog/Launch", channel: "published" });
```

- [x] Custom channels for previews, releases, and apps.
- [x] Types generated from your schemas.
- [x] Webhooks that rebuild your site when content goes live.

> Writers stay in the editor. No forms or field-only screens. Content is written as real documents.

## Questions

### Can I use it with Next.js, Astro, or Nuxt?

Yes. The content API works from any language, and the TypeScript SDK runs in Node.js, browsers, and workers.

### Do I get types for my content?

Yes. Run `andesine types generate` to make TypeScript types from your schemas.

### Can I preview drafts?

Yes. Read current content, or use channels for previews and releases.

### Can content changes rebuild my site?

Yes. Webhooks call your build when content changes, and the SDK verifies each one.

### Can I host it myself?

Yes. Andesine is open source (AGPL). Self-hosting includes Pro features.

## Links

- [Andesine](https://andesine.app/index.md)
- [Content model](https://andesine.app/product/content-model/index.md)
- [API & CLI](https://andesine.app/product/developers/index.md)
- [Sign up](https://andesine.app/auth/sign-up)
