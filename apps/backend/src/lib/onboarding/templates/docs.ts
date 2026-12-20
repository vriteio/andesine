import { type ExampleCollection } from "../example-content";
import { DOCS_URL, fragment, schema } from "./helpers";

// Product docs: a published tree of sections, elements, and a site.
const createDocsTemplate = (): ExampleCollection[] => [
  {
    name: "Start here",
    entries: [
      {
        mdx: `# Set up your docs

**Docs** is the start of your documentation. Each collection inside it is a section, and each entry is a page.

<Steps>
<Step title="Write">
Rewrite [Introduction](entry:/Docs/Getting%20started/Introduction) and [Quickstart](entry:/Docs/Getting%20started/Quickstart) for your product. Add a page with **+** next to a section.
</Step>
<Step title="Publish">
Open the publishing menu in the editor toolbar, and select **Publish current**. Readers see only published pages.
</Step>
<Step title="Make a site">
This template comes with the **Andesine Pages** extension, which hosts your docs site. Open the menu of **Docs**, open the **Setup** page of Andesine Pages, and create the site.
</Step>
</Steps>

<CardGrid>
<Card title="Hosted sites">Search and AI answers for your readers. [Read more](${DOCS_URL}/publishing/hosted-sites/)</Card>
<Card title="GitHub sync">Keep the docs as Markdown files in your repository. [Read more](${DOCS_URL}/publishing/github-sync/)</Card>
</CardGrid>
`
      },
      {
        mdx: `# Docs elements

Type \`/\` in the editor to add an element. These are the ones docs use most.

<Callout type="tip" title="Callout">
A note, tip, or warning that readers must not miss.
</Callout>

<Tabs>
<Tab label="npm">
\`\`\`bash
npm install your-package
\`\`\`
</Tab>
<Tab label="pnpm">
\`\`\`bash
pnpm add your-package
\`\`\`
</Tab>
</Tabs>

Code blocks can have a title, and **Tabs** show the same step for different tools.

<Callout type="note">
With **Andesine Pages**, you see elements as they look on your site while you edit. If you build your own site, it decides how they look, and you can remove Pages in **Settings → Extensions**.
</Callout>
`
      }
    ]
  },
  {
    name: "Docs",
    publishing: true,
    schema: schema([fragment("Description", false), fragment("Content")]),
    entries: [],
    collections: [
      {
        name: "Getting started",
        entries: [
          {
            mdx: `# Introduction

<Fragment name="Description">
What your product does, and who it is for.
</Fragment>

<Fragment name="Content">
Say what your product does and who it is for. Replace this text with your own.

## Where to start

Read [Quickstart](entry:/Docs/Getting%20started/Quickstart) for the shortest path to a first result.
</Fragment>
`
          },
          {
            mdx: `# Quickstart

<Fragment name="Description">
The shortest path to a first result.
</Fragment>

<Fragment name="Content">
<Steps>
<Step title="Install">
\`\`\`bash title="Terminal"
npm install your-package
\`\`\`
</Step>
<Step title="Make a request">
\`\`\`ts title="index.ts"
import { createClient } from "your-package";

const client = createClient({ apiKey: process.env.API_KEY });
\`\`\`
</Step>
</Steps>
</Fragment>
`
          }
        ]
      },
      {
        name: "Guides",
        entries: [
          {
            mdx: `# Authentication

<Fragment name="Description">
How to authenticate requests.
</Fragment>

<Fragment name="Content">
Explain one task from start to end in each guide.

<Callout type="note">
Keep API keys on your server. Never put them in a browser.
</Callout>
</Fragment>
`
          }
        ]
      },
      {
        name: "Reference",
        entries: [
          {
            mdx: `# Configuration

<Fragment name="Description">
All options, with their defaults.
</Fragment>

<Fragment name="Content">
| Option | Type | Default | Description |
| --- | --- | --- | --- |
| \`apiKey\` | string | | Your API key |
| \`timeout\` | number | \`30000\` | Request timeout, in milliseconds |
</Fragment>
`
          }
        ]
      }
    ]
  }
];

export { createDocsTemplate };
