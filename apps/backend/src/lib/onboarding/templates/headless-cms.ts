import { type ExampleCollection } from "../example-content";
import { DOCS_URL, fragment, property, schema, select } from "./helpers";

// Headless CMS: content types with rich schemas, channels, and the API.
const createHeadlessCMSTemplate = (): ExampleCollection[] => [
  {
    name: "Start here",
    entries: [
      {
        mdx: `# Model your content

Each collection is a content type, and its schema sets the fields that your site reads. Compare the two here:

| Collection | Fields |
| --- | --- |
| [Blog](entry:/Blog/Hello%20world) | Status, Publish date, Author, Tags, Featured, Summary, Content |
| [Changelog](entry:/Changelog/Version%201.0) | Version, Release date, Type, Content |

To change the fields, open the menu of a collection, and select **Edit schema**. Then select **Save & apply**, and Andesine migrates the entries.

More: [Schemas](${DOCS_URL}/organizing-content/schemas/)
`
      },
      {
        mdx: `# Publish and preview

You edit a draft. Your site reads only what you publish, so half-done posts never show.

1. Open [Hello world](entry:/Blog/Hello%20world), and set **Status** to **Ready**.
2. Open the publishing menu in the editor toolbar, and select **Publish current**.
3. Open **Versions** to compare or restore an earlier version.

<Callout type="tip" title="Preview before you go live">
Add a **Staging** channel in **Settings → Publishing → Channels**, and point a preview site at it.
</Callout>
`
      },
      {
        mdx: `# Fetch content

Create an API key in **Settings → API**, then read published entries from your site.

<Tabs>
<Tab label="SDK">
\`\`\`ts title="posts.ts"
import { createClient } from "@andesine/sdk";

const client = createClient({ apiKey: process.env.ANDESINE_API_KEY });
const tree = await client.content.getTree({ channel: "published" });
\`\`\`
</Tab>
<Tab label="Types">
\`\`\`bash title="Terminal"
npx andesine types generate
\`\`\`

The CLI makes TypeScript types from your schemas.
</Tab>
<Tab label="Webhooks">
Add a webhook in **Settings → API** to rebuild your site each time you publish.
</Tab>
</Tabs>

More: [API overview](${DOCS_URL}/developers/api-overview/)
`
      }
    ]
  },
  {
    name: "Blog",
    publishing: true,
    schema: schema([
      select("Status", ["Draft", "Ready"]),
      property("Publish date", "date"),
      property("Author", "people"),
      property("Tags", "multi-select", ["Product", "News", "Guides"]),
      property("Featured", "checkbox"),
      fragment("Summary", false),
      fragment("Content")
    ]),
    entries: [
      {
        mdx: `# Hello world

<Property name="Status" value="Draft" />

<Property name="Tags" value={["News"]} />

<Property name="Featured" value={true} />

<Fragment name="Summary">
An example post. Replace it with your first real post.
</Fragment>

<Fragment name="Content">
This is an example post. The fields above come from the Blog schema, so each post has the same structure.

Add images, code, and other blocks with \`/\`.
</Fragment>
`
      },
      {
        mdx: `# Writing guidelines

<Property name="Status" value="Draft" />

<Property name="Tags" value={["Guides"]} />

<Fragment name="Summary">
Tone, length, and how to pick tags.
</Fragment>

<Fragment name="Content">
- **Tone:** clear and friendly.
- **Length:** 500 to 1,500 words.
- **Tags:** one or two from the list.
</Fragment>
`
      }
    ]
  },
  {
    name: "Changelog",
    publishing: true,
    schema: schema([
      property("Version", "text"),
      property("Release date", "date"),
      select("Type", ["Feature", "Improvement", "Fix"]),
      fragment("Content")
    ]),
    entries: [
      {
        mdx: `# Version 1.0

<Property name="Version" value="1.0.0" />

<Property name="Type" value="Feature" />

<Fragment name="Content">
A different content type, with different fields. Your app can show these entries as a changelog page or a "What's new" popup.
</Fragment>
`
      }
    ]
  }
];

export { createHeadlessCMSTemplate };
