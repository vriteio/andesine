import { FramedScreenshot, type ScreenshotImage } from "../shared/screenshot";
import {
  Accordion,
  Callout,
  Checklist,
  CodeTabs,
  Steps,
  tableClass,
  type CodeTab
} from "../shared/content-blocks";
import { type FAQItem } from "./faq";
import { FragmentLabel, Properties, type Property } from "../shell/entry-blocks";
import { type Component, For } from "solid-js";
import clsx from "clsx";

interface CodeSectionProps {
  code: CodeTab[];
}

interface ScreenshotSectionProps {
  screenshot: ScreenshotImage;
}

interface QuestionsProps {
  items: FAQItem[];
}

const cmsFaq: FAQItem[] = [
  {
    question: "Can I use it with Next.js, Astro, or Nuxt?",
    answer:
      "Yes. The content API works from any language, and the TypeScript SDK runs in Node.js, browsers, and workers."
  },
  {
    question: "Do I get types for my content?",
    answer: "Yes. Run `andesine types generate` to make TypeScript types from your schemas."
  },
  {
    question: "Can I preview drafts?",
    answer: "Yes. Read current content, or use channels for previews and releases."
  },
  {
    question: "Can content changes rebuild my site?",
    answer: "Yes. Webhooks call your build when content changes, and the SDK verifies each one."
  },
  {
    question: "Can I host it myself?",
    answer: "Yes. Andesine is open source (AGPL). Self-hosting includes Pro features."
  }
];
const docsFaq: FAQItem[] = [
  {
    question: "Can I keep my Markdown docs in Git?",
    answer:
      "Yes. GitHub Sync brings in your Markdown or MDX files and keeps them in sync, both ways. Writers do not need Git."
  },
  {
    question: "Can I use my own domain?",
    answer:
      "With Andesine Pages, on the Pro plan. With the open-source Pages template, use any domain and host the site anywhere."
  },
  {
    question: "Can I add an API reference?",
    answer: "Yes, from an OpenAPI 3.0 or 3.1 spec."
  },
  {
    question: "Can AI tools read my docs?",
    answer:
      "Yes, with the Pages template. Each site has `llms.txt`, a Markdown version of each page, and WebMCP tools for browser agents."
  }
];
const knowledgeFaq: FAQItem[] = [
  {
    question: "Are roles on the free plan?",
    answer:
      "No. On Free, every member is an admin. Roles, groups, and restricted collections are part of Pro."
  },
  {
    question: "Can people outside my team see some pages?",
    answer:
      "Yes. Share a public link, or add guests on Pro. Guests see only the collections you give them."
  },
  {
    question: "Do AI answers show restricted pages?",
    answer: "Only to people who can open them. Answers use the same access as search."
  },
  {
    question: "Is every change saved?",
    answer: "Yes. See who changed what, and restore any version."
  },
  {
    question: "Is my content used to train AI models?",
    answer: "No. We exclusively use AI providers that do not train on the API data."
  }
];
const hubFaq: FAQItem[] = [
  {
    question: "Do people and agents use the same content?",
    answer: "Yes. There is one workspace, so you have nothing to copy or sync."
  },
  {
    question: "Can my other tools get changes?",
    answer: "Yes. Webhooks tell them when content changes, and the API reads and writes it."
  },
  {
    question: "Which AI apps can connect?",
    answer: "Any app with MCP support, such as Claude, ChatGPT, Cursor, VS Code, and Claude Code."
  }
];
const docsSteps = [
  { title: "Write", text: "Type `/` for any block, or use Markdown shortcuts." },
  { title: "Review", text: "Comment and edit together, in real time." },
  { title: "Publish", text: "In one click, when it's ready. Every version is saved." }
];
const postProperties: Property[] = [
  { type: "select", label: "Status", value: "Published" },
  { type: "date", label: "Release date", value: "2026-12-09" },
  { type: "multi-select", label: "Tags", value: ["Product", "News"] }
];
const deliveryCode: CodeTab[] = [
  {
    title: "fetch-post.ts",
    language: "typescript",
    code: `import { createClient } from "@andesine/sdk";

const client = createClient({ apiKey: process.env.ANDESINE_API_KEY });
const post = await client.content.get({ path: "/Blog/Launch", channel: "published" });`
  },
  {
    title: "response.json",
    language: "json",
    code: `{
  "name": "Launch week",
  "path": "/Blog/Launch",
  "properties": {
    "status": { "name": "Status", "type": "select", "value": "Published" },
    "releaseDate": { "name": "Release date", "type": "date", "value": "2026-12-09" },
    "tags": { "name": "Tags", "type": "multi-select", "value": ["Product", "News"] }
  },
  "fragments": {
    "summary": { "name": "Summary", "content": { … } }
  },
  "content": { … }
}`
  },
  {
    title: "types.ts",
    language: "typescript",
    code: `// Part of the output of andesine types generate.
properties: {
  releaseDate: { name: string; type: "date"; value: string };
  status: { name: string; type: "select"; value: "" | "Draft" | "Published" };
  tags: { name: string; type: "multi-select"; value: Array<"News" | "Product"> };
};
fragments: {
  summary: { name: string; content: FragmentDocument<"paragraph"> };
};`
  }
];
// The default roles of a new workspace, from `apps/backend/src/services/workspaces/create.ts`.
const roles = [
  ["Admin", "Everything, including members and billing"],
  ["Developer", "Write, share, publish, and manage API keys"],
  ["Editor", "Write, share, and publish"],
  ["Commenter", "Read and comment"],
  ["Viewer", "Read"]
];
const agentCode: CodeTab[] = [
  {
    title: "Claude Code",
    language: "shell",
    code: "claude mcp add --transport http andesine https://api.andesine.app/mcp"
  },
  {
    title: "Cursor",
    language: "json",
    code: `{
  "mcpServers": {
    "andesine": { "url": "https://api.andesine.app/mcp" }
  }
}`
  },
  {
    title: "VS Code",
    language: "json",
    code: `{
  "servers": {
    "andesine": { "type": "http", "url": "https://api.andesine.app/mcp" }
  }
}`
  }
];

const DocsWriting: Component = () => (
  <>
    <h2 id="docs-writing-title">Easy to write.</h2>
    <p>An editor everyone can use.</p>
    <Steps steps={docsSteps} />
  </>
);
const DocsPublishing: Component<ScreenshotSectionProps> = (props) => (
  <>
    <h2 id="docs-publishing-title">Published your way.</h2>
    <p>A site, your repo, or your app.</p>
    <FramedScreenshot
      image={props.screenshot}
      label="The GitHub Sync extension's panel and sync details page"
    />
    <Checklist
      items={[
        "A hosted site with search and AI answers.",
        "Markdown or MDX in your GitHub repo, synced both ways.",
        "The content API, for any website or app."
      ]}
    />
    <Callout title="One source for docs and answers.">
      The site, its AI answers, and your agents all read the same pages.
    </Callout>
  </>
);
const CmsStructure: Component = () => (
  <>
    <h2 id="cms-structure-title">Structured from the start.</h2>
    <p>Fields your apps can count on.</p>
    <Properties properties={postProperties} />
    <FragmentLabel label="Content" />
    <p>Define fields once, and every entry in the collection gets them.</p>
  </>
);
const CmsDelivery: Component<CodeSectionProps> = (props) => (
  <>
    <h2 id="cms-delivery-title">Delivered anywhere.</h2>
    <p>Your content, in your stack.</p>
    <CodeTabs tabs={props.code} />
    <Checklist
      items={[
        "Custom channels for previews, releases, and apps.",
        "Types generated from your schemas.",
        "Webhooks that rebuild your site when content goes live."
      ]}
    />
    <Callout title="Writers stay in the editor.">
      No forms or field-only screens. Content is written as real documents.
    </Callout>
  </>
);
const KnowledgeSearch: Component<ScreenshotSectionProps> = (props) => (
  <>
    <h2 id="knowledge-search-title">Find anything.</h2>
    <p>Answers, not hunting.</p>
    <Checklist
      items={[
        "Search any page as you type.",
        "Ask a question, and get an answer that links to its pages.",
        "Filter by status, team, or any other field."
      ]}
    />
    <FramedScreenshot image={props.screenshot} label="Search with a filter on a property" />
    <Callout title="In your AI app too.">
      Claude, ChatGPT, and Cursor get the same answers through MCP.
    </Callout>
  </>
);
const KnowledgeAccess: Component = () => (
  <>
    <h2 id="knowledge-access-title">You decide who sees what.</h2>
    <p>At any level, to any degree.</p>
    <div class="not-prose my-2 overflow-x-auto">
      <table class={clsx("w-full", tableClass)}>
        <thead>
          <tr>
            <th>Role</th>
            <th>Can</th>
          </tr>
        </thead>
        <tbody>
          <For each={roles}>
            {([role, can]) => (
              <tr>
                <td class="font-medium text-base-700">{role}</td>
                <td>{can}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
    <p>On Pro, make your own roles, and keep restricted collections to the people who need them.</p>
  </>
);
const HubAgents: Component<CodeSectionProps> = (props) => (
  <>
    <h2 id="hub-agents-title">Bring your own agent.</h2>
    <p>Connect any AI app through MCP.</p>
    <CodeTabs tabs={props.code} />
    <p>Agents see only what you allow.</p>
  </>
);
const HubSync: Component = () => (
  <>
    <h2 id="hub-sync-title">Change it once.</h2>
    <p>Everything that reads it stays current.</p>
    <Checklist
      items={[
        "Agents and people get the same answers, with links.",
        "Your apps read the same content through the API.",
        "Webhooks tell every system when something changes."
      ]}
    />
  </>
);

// Questions before the call to action, as accordion blocks.
const Questions: Component<QuestionsProps> = (props) => (
  <>
    <h2 id="questions-title">Questions.</h2>
    <Accordion items={props.items} />
  </>
);

export {
  agentCode,
  cmsFaq,
  docsFaq,
  hubFaq,
  knowledgeFaq,
  Questions,
  CmsDelivery,
  CmsStructure,
  deliveryCode,
  DocsPublishing,
  DocsWriting,
  HubAgents,
  HubSync,
  KnowledgeAccess,
  KnowledgeSearch
};
