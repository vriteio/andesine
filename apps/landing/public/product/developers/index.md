---
title: API & CLI — Andesine
description: Read, write, and publish Andesine content from code with the API, the TypeScript SDK, the CLI, and webhooks.
---

# API & CLI

Your content, in your code. An API, a TypeScript SDK, and a CLI, with types from your schemas.

## Every way in

Pick the tool that fits.

```ts
import { createClient } from "@andesine/sdk";

const client = createClient({ apiKey: process.env.ANDESINE_API_KEY });
const post = await client.content.get({ path: "/Blog/Launch", channel: "published" });
```

```sh
curl "https://api.andesine.app/content/entries/get?path=/Blog/Launch&channel=published" \
  -H "Authorization: Bearer $ANDESINE_API_KEY"
npx andesine types generate
```

- Secret keys for servers, publishable keys for browsers.
- Convert content to Markdown, MDX, HTML, and more.

## Fits into your stack

Stay in sync, automatically.

```ts
import { verifyWebhook } from "@andesine/sdk/webhooks";

const event = await verifyWebhook({ body, headers, secret });

if (event.type === "entry.content_saved") await rebuildSite();
```

- [x] Get a request when content changes or goes live.
- [x] Run `andesine types generate` in CI to keep types current.

## Questions

### Does it work with Next.js, Astro, or Nuxt?

Yes. The TypeScript SDK runs in Node.js, browsers, and workers, and the HTTP API works from any language.

### Is there a GraphQL API?

No. Andesine has a REST API with an OpenAPI spec, and a typed TypeScript SDK.

### Is the API on the free plan?

Yes. Free allows 600 requests a minute, and Pro allows 6,000. Each response has `X-RateLimit-*` headers.

### Am I locked in?

No. Andesine is open source, the SDK is MIT, and you can export content to Markdown, MDX, or HTML. You can also host it yourself.

## Links

- [Andesine](https://andesine.app/index.md)
- [API overview](https://andesine.app/docs/developers/api-overview/)
- [OpenAPI](https://api.andesine.app/openapi.json)
- [Sign up](https://andesine.app/auth/sign-up)
