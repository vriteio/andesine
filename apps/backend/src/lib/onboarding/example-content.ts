import { SCHEMA_BLOCK_TYPES, type SchemaDefinition } from "@andesine/contracts/schema";

interface ExampleComment {
  quote: string;
  content: string;
  suggestion?: string;
}
interface ExampleEntry {
  mdx: string;
  comments?: ExampleComment[];
  published?: boolean;
}
interface ExampleCollection {
  name: string;
  entries: ExampleEntry[];
  collections?: ExampleCollection[];
  publishing?: boolean;
  schema?: SchemaDefinition;
}

const createExampleSchema = (): SchemaDefinition => ({
  formatVersion: 1,
  fields: [
    {
      id: crypto.randomUUID(),
      kind: "property",
      label: "Topic",
      type: "select",
      initialValue: "Properties",
      options: ["Properties", "Fragments", "Publishing"]
    },
    {
      id: crypto.randomUUID(),
      kind: "property",
      label: "Reading time",
      type: "number",
      initialValue: "",
      options: []
    },
    {
      id: crypto.randomUUID(),
      kind: "property",
      label: "Featured",
      type: "checkbox",
      initialValue: false,
      options: []
    },
    {
      id: crypto.randomUUID(),
      kind: "fragment",
      label: "Summary",
      allowedBlocks: [],
      initialContent: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "A short summary for cards and search results." }]
        }
      ]
    },
    {
      id: crypto.randomUUID(),
      kind: "fragment",
      label: "Content",
      allowedBlocks: [...SCHEMA_BLOCK_TYPES],
      initialContent: [{ type: "paragraph" }]
    }
  ]
});
const createNestedSchema = (): SchemaDefinition => ({
  formatVersion: 1,
  fields: [
    {
      id: crypto.randomUUID(),
      kind: "property",
      label: "Level",
      type: "select",
      initialValue: "Beginner",
      options: ["Beginner", "Advanced"]
    }
  ]
});
const createPublishingCollection = (apiURL: string): ExampleCollection => ({
  name: "Publishing",
  publishing: true,
  entries: [
    {
      published: true,
      mdx: `# Publish your content

You edit a draft. Your sites, apps, and agents read published content only, so they don't see changes that aren't ready.

| | Draft | Published |
| --- | --- | --- |
| Who sees it | Your team, in the editor | Sites, apps, and agents |
| When it changes | As you type | When you publish |
| History | Versions are saved automatically | Each publish is a snapshot of the channel |

This entry is already published, so the API, MCP, and Pages can read it now.

## Publish an entry

1. Open an entry of this collection, for example **Elements**.
2. Open the publishing menu in the editor toolbar.
3. Select **Publish current**. Your next edits stay in the draft until you publish again.

## Turn on publishing

Publishing is turned on for each collection, in its menu. It's on for this collection, but not for **Getting started** or **Schemas and properties**.

## Versions and channels

Andesine saves versions of each entry. You can compare a version with the draft, restore it, or publish an older version.

Each workspace has the **Published** channel. Add more channels in **Settings → Publishing → Channels**, for example a **Staging** channel for a preview site.
`
    },
    {
      mdx: `# Elements

Elements are components in your content, such as callouts, steps, cards, and tabs. Type \`/\` in the editor and select one from the menu.

Andesine stores elements as they are. Your site or app decides how to show them.

<Callout type="tip" title="See elements as they look on your site">
Install the **Andesine Pages** extension. The elements on this page then show as they do on a Pages site, and you edit them directly.
</Callout>

<Steps>
<Step title="Add an element">
Type \`/\` and select a component, for example **Callout**.
</Step>
<Step title="Edit it">
Open the block menu of the element to edit its tag and attributes.
</Step>
</Steps>

<CardGrid>
<Card title="Callout">A note, tip, or warning.</Card>
<Card title="Tabs">The same content for different cases.</Card>
</CardGrid>

<Tabs>
<Tab label="Docs site">
Pages shows each element as a site component.
</Tab>
<Tab label="Your app">
The API returns elements as MDX tags. Converters change them to other formats, such as HTML.
</Tab>
</Tabs>
`
    },
    {
      mdx: `# Make a site with Andesine Pages

The **Andesine Pages** extension turns a collection into a documentation site, with search and AI answers. Andesine hosts the site and updates it each time you publish.

<Steps>
<Step title="Install the extension">
Go to **Settings → Extensions → Catalog**, select **Andesine Pages**, and install it.
</Step>
<Step title="Open the setup">
Open the menu of this collection, and open the **Setup** page of Andesine Pages.
</Step>
<Step title="Create the site">
Type a subdomain, select the **Published** channel, and select **Create site**.
</Step>
<Step title="Publish">
Publish this collection. The site shows the published entries when the build is done.
</Step>
</Steps>

Each collection is a navigation group, and each entry is a page. Elements, such as these steps, show as site components.
`
    },
    {
      mdx: `# Connect apps and agents

Published content is available in many ways. Pick the one that fits what you build.

<Tabs>
<Tab label="AI agents (MCP)">
Add the Andesine MCP server as a custom connector in Claude, ChatGPT, Cursor, or another client, with this URL:

\`\`\`text title="MCP server URL"
${apiURL}/mcp
\`\`\`

Sign in, and select this workspace. Agents can then answer questions with your content, and, with write access, keep it up to date.
</Tab>
<Tab label="API and SDK">
Create an API key in **Settings → API**, and read published content:

\`\`\`bash title="Install"
npm install @andesine/sdk
\`\`\`

\`\`\`ts title="read-content.ts"
import { createClient } from "@andesine/sdk";

const client = createClient({
  baseURL: "${apiURL}",
  apiKey: process.env.ANDESINE_API_KEY
});
const tree = await client.content.getTree({ channel: "published" });
\`\`\`
</Tab>
<Tab label="Pages">
Install the Andesine Pages extension to host a documentation site for a collection, with search and AI answers. The site updates each time you publish.
</Tab>
<Tab label="CLI">
Read and write content from a terminal, a script, or CI:

\`\`\`bash title="Terminal"
npx andesine auth login
\`\`\`
</Tab>
</Tabs>

<Callout type="tip">
Browsers use publishable keys, which can only read published content.
</Callout>
`
    }
  ]
});
const createSchemasCollection = (): ExampleCollection => ({
  name: "Schemas and properties",
  schema: createExampleSchema(),
  collections: [
    {
      name: "Nested collection",
      schema: createNestedSchema(),
      entries: [
        {
          mdx: `# Inherited fields

<Property name="Topic" value="Properties" />

<Property name="Reading time" value={1} />

<Property name="Featured" value={false} />

<Property name="Level" value="Advanced" />

<Fragment name="Summary">
Collections inside a collection with a schema get its fields, and can add more.
</Fragment>

<Fragment name="Content">
This entry is in a collection inside **Schemas and properties**, so it has the same fields as its parent collection.

**Nested collection** also has a schema of its own, which adds the **Level** property. Only the entries of this collection have it.

To see it, open the menu of **Nested collection**, and select **Edit schema**. The fields of the parent show **Inherited from parent schema**, and you can't change them here.
</Fragment>
`
        }
      ]
    }
  ],
  entries: [
    {
      mdx: `# What a schema does

<Property name="Topic" value="Properties" />

<Property name="Reading time" value={2} />

<Property name="Featured" value={true} />

<Fragment name="Summary">
Give all entries of a collection the same structured fields.
</Fragment>

<Fragment name="Content">
A schema gives all entries of a collection the same fields. This collection has one: look at the **Topic**, **Reading time**, **Featured**, and **Summary** fields above this text.

## Properties

A property holds one value:

| Type | Example value |
| --- | --- |
| Text | Alex |
| Number | 3 |
| Checkbox | On or off |
| Date | 2026-11-02 |
| URL | https://andesine.app |
| Select | Draft, Review, or Done |
| Multi-select | Setup, API |

## Fragments

A fragment is a named area of rich content, such as **Summary** or **Content**. You can limit the blocks that writers use in it, and give new entries initial content.

All content of an entry is inside a field, so each schema has at least one fragment for the body.
</Fragment>
`
    },
    {
      mdx: `# Edit this schema

<Property name="Topic" value="Fragments" />

<Property name="Reading time" value={2} />

<Property name="Featured" value={false} />

<Fragment name="Summary">
Add, change, or remove fields, and apply the schema to the entries.
</Fragment>

<Fragment name="Content">
1. Open the menu of the **Schemas and properties** collection in the explorer, and select **Edit schema**.
2. Type \`/\` to add properties and fragments. Select a field to change its name, type, and options.
3. Select **Save & apply**. Andesine migrates the existing entries to the new version.

Collections inside this collection get the same fields, and can add more with their own schema. **Nested collection** is an example.

> When you remove a field, the entries lose the values of that field. Andesine asks you to confirm first, and saves a version of each entry before the migration.
</Fragment>
`
    },
    {
      mdx: `# Fields in your sites and apps

<Property name="Topic" value="Publishing" />

<Property name="Reading time" value={3} />

<Property name="Featured" value={true} />

<Fragment name="Summary">
Published fields go to the API, your sites, and your agents with the content.
</Fragment>

<Fragment name="Content">
When you publish an entry, its fields are published with it. Sites and apps can then show a topic, sort by reading time, or show the summary on cards.

## Try it

Publishing is off for this collection. To publish these entries:

1. Open the menu of this collection, and select **Enable publishing**.
2. Publish an entry. Its fields are now in the API.

## In the API

The API returns each property by a key made from its name, for example \`readingTime\` for **Reading time**. Fragments return their content as JSON or as MDX.

The CLI makes TypeScript types from your schemas, so your editor knows the fields of each collection:

\`\`\`bash title="Terminal"
npx andesine types generate
\`\`\`
</Fragment>
`
    }
  ]
});
const createGettingStartedCollection = (): ExampleCollection => ({
  name: "Getting started",
  entries: [
    {
      mdx: `# Welcome to Andesine

Andesine is a **knowledge base** and a **headless CMS** in one place. Your team writes and organizes content here, and your sites, apps, and AI agents read it.

Each entry of this guide is yours. Edit it, move it, or delete it when you no longer need it.

## Your first steps

- [ ] Change some text in this entry. Changes save automatically.
- [ ] Read [Write and organize](entry:/Getting%20started/Write%20and%20organize).
- [ ] Reply to a comment in [Comments and suggestions](entry:/Getting%20started/Comments%20and%20suggestions).
- [ ] Invite a teammate.

## When you're ready for more

| Collection | What you learn |
| --- | --- |
| [Publishing](entry:/Publishing/Publish%20your%20content) | Publish content, use elements, and make a site with Andesine Pages |
| [Schemas and properties](entry:/Schemas%20and%20properties/What%20a%20schema%20does) | Add structured fields to the entries of a collection |
`
    },
    {
      mdx: `# Write and organize

Each entry is one document. Your team can edit the same entry at the same time, and you see the cursors of other people as they type.

## Formatting

The editor supports Markdown shortcuts as you type:

| Type | To get |
| --- | --- |
| \`#\`, \`##\`, or \`###\` and a space | A heading |
| \`-\` and a space | A bullet list |
| \`1.\` and a space | A numbered list |
| \`[ ]\` and a space | A task list |
| \`>\` and a space | A quote |
| Three backticks | A code block |
| \`---\` | A divider |

Text can be **bold**, *italic*, ~~struck through~~, \`inline code\`, or a [link](https://andesine.app).

Type \`/\` to see all blocks you can add.

## Images

Drop an image file or an image URL on the placeholder below to upload it.

![An image of your choice]()

## Code blocks

Code blocks have syntax highlighting, and they can have a title:

\`\`\`ts title="hello.ts"
const greet = (name: string) => \`Hello, \${name}!\`;

console.log(greet("Andesine"));
\`\`\`

## Organize

1. Use the explorer in the side panel to create entries and collections.
2. Drag items in the explorer to move them, or to change their order.
3. Use search to find content in all collections.

Collections can contain other collections, so you can make a tree for each product, team, or site.
`
    },
    {
      comments: [
        {
          quote: "mention a teammate",
          content: "This is a comment. Reply to it, then select Resolve when you're done."
        },
        {
          quote: "Suggestions are a good way to review changes.",
          suggestion: "Suggestions let your team review changes before they go in.",
          content: "This is a suggestion. Accept it to change the text, or reject it."
        }
      ],
      mdx: `# Comments and suggestions

Your team can discuss an entry, and propose changes for others to review, without changing the text directly.

## Comments

Select text in the editor, and add a comment to it. Comments show in the **Comments** panel on the right. Reply to a comment, mention a teammate to tell them, and select **Resolve** when the discussion is done.

## Suggestions

Open the editing mode menu in the editor toolbar, and change it from **Editing** to **Suggesting**. Your next edits are then suggestions, which others accept or reject.

Suggestions are a good way to review changes.

This entry already has a comment and a suggestion. Open the **Comments** panel to see them.
`
    }
  ]
});
// Entries can link only to guide entries in later collections, or later in the same collection.
const createExampleGuide = (apiURL: string): ExampleCollection[] => [
  createGettingStartedCollection(),
  createPublishingCollection(apiURL),
  createSchemasCollection()
];

export { createExampleGuide };
export type { ExampleCollection, ExampleComment, ExampleEntry };
