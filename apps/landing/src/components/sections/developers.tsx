import { Checklist, CodeTabs, type CodeTab } from "../shared/content-blocks";
import type { FAQItem } from "./faq";
import { type Component } from "solid-js";

interface CodeSectionProps {
  code: CodeTab[];
}

const developersFaq: FAQItem[] = [
  {
    question: "Does it work with Next.js, Astro, or Nuxt?",
    answer:
      "Yes. The TypeScript SDK runs in Node.js, browsers, and workers, and the HTTP API works from any language."
  },
  {
    question: "Is there a GraphQL API?",
    answer: "No. Andesine has a REST API with an OpenAPI spec, and a typed TypeScript SDK."
  },
  {
    question: "Is the API on the free plan?",
    answer:
      "Yes. Free allows 600 requests a minute, and Pro allows 6,000. Each response has `X-RateLimit-*` headers."
  },
  {
    question: "Am I locked in?",
    answer:
      "No. Andesine is open source, the SDK is MIT, and you can export content to Markdown, MDX, or HTML. You can also host it yourself."
  }
];
const toolsCode: CodeTab[] = [
  {
    title: "SDK",
    language: "typescript",
    code: `import { createClient } from "@andesine/sdk";

const client = createClient({ apiKey: process.env.ANDESINE_API_KEY });
const post = await client.content.get({ path: "/Blog/Launch", channel: "published" });`
  },
  {
    title: "HTTP",
    language: "shell",
    code: `curl "https://api.andesine.app/content/entries/get?path=/Blog/Launch&channel=published" \\
  -H "Authorization: Bearer $ANDESINE_API_KEY"`
  },
  {
    title: "CLI",
    language: "shell",
    code: "npx andesine types generate"
  }
];
// Shortened from the SDK's webhook receiver guide, `packages/public/sdk/WEBHOOKS.md`.
const webhookCode: CodeTab[] = [
  {
    title: "webhook.ts",
    language: "typescript",
    code: `import { verifyWebhook } from "@andesine/sdk/webhooks";

const event = await verifyWebhook({ body, headers, secret });

if (event.type === "entry.content_saved") await rebuildSite();`
  }
];

const DeveloperTools: Component<CodeSectionProps> = (props) => (
  <>
    <h2 id="developer-tools-title">Every way in.</h2>
    <p>Pick the tool that fits.</p>
    <CodeTabs tabs={props.code} />
    <ul>
      <li>Secret keys for servers, publishable keys for browsers.</li>
      <li>Convert content to Markdown, MDX, HTML, and more.</li>
    </ul>
  </>
);
const DeveloperStack: Component<CodeSectionProps> = (props) => (
  <>
    <h2 id="developer-stack-title">Fits into your stack.</h2>
    <p>Stay in sync, automatically.</p>
    <CodeTabs tabs={props.code} />
    <Checklist
      items={[
        "Get a request when content changes or goes live.",
        "Run `andesine types generate` in CI to keep types current."
      ]}
    />
  </>
);

export { developersFaq, DeveloperStack, DeveloperTools, toolsCode, webhookCode };
