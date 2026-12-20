import { type ExampleCollection } from "../example-content";
import { DOCS_URL, fragment, property, schema, select } from "./helpers";

// Centralized hub: checked facts and rules that agents and apps read.
const createCentralHubTemplate = (apiURL: string): ExampleCollection[] => [
  {
    name: "Start here",
    entries: [
      {
        mdx: `# Connect your agents

**Facts** and **Agent rules** are one source of truth for your team, your apps, and AI agents. Agents read them through MCP, and apps through the API.

<Steps>
<Step title="Add the MCP server">
Add this URL as a custom connector in Claude, ChatGPT, Cursor, or another client:

\`\`\`text title="MCP server URL"
${apiURL}/mcp
\`\`\`
</Step>
<Step title="Sign in">
Sign in, and select this workspace.
</Step>
<Step title="Ask">
Try: "What do our facts say about refunds?" or "Write a support reply that follows our agent rules."
</Step>
</Steps>

<Callout type="tip" title="Agents can keep facts current">
With write access, an agent can suggest edits. You review them in the **Comments** panel, and accept or reject each one.
</Callout>

Search here too: press **Ctrl K** (**⌘ K** on a Mac), and ask a question.

More: [Connect an AI app](${DOCS_URL}/ai-agents/connect-an-ai-app/), [API overview](${DOCS_URL}/developers/api-overview/)
`
      }
    ]
  },
  {
    name: "Facts",
    schema: schema([
      select("Area", ["Product", "Pricing", "Policies"]),
      property("Verified", "checkbox"),
      property("Last checked", "date"),
      property("Source", "url"),
      fragment("Content")
    ]),
    collections: [
      {
        name: "Policies",
        entries: [
          {
            mdx: `# Refund policy

<Property name="Area" value="Policies" />

<Property name="Verified" value={false} />

<Fragment name="Content">
**Policies** is inside **Facts**, so it has the same fields.

- **Refunds:** for example, within 30 days, no questions asked.
- **How:** for example, reply to the receipt email.
</Fragment>
`
          }
        ]
      }
    ],
    entries: [
      {
        mdx: `# Product overview

<Property name="Area" value="Product" />

<Property name="Verified" value={false} />

<Fragment name="Content">
Short facts that people and agents can quote. Set **Verified** when someone has checked them.

- **Name:** your product name.
- **What it does:** one sentence about your product.
- **Who it is for:** the people who use it.
- **Support:** an email address or a link.
</Fragment>
`
      },
      {
        mdx: `# Pricing

<Property name="Area" value="Pricing" />

<Property name="Verified" value={false} />

<Fragment name="Content">
| Plan | Price | For |
| --- | --- | --- |
| Free | $0 | Trying it out |
| Pro | $10 per month | Small teams |
</Fragment>
`
      }
    ]
  },
  {
    name: "Agent rules",
    entries: [
      {
        mdx: `# Tone of voice

Rules that agents follow when they write for you.

- Write short, plain sentences.
- Quote facts from **Facts** only. If a fact is missing, say so.
- Never promise a date or a discount.
`
      }
    ]
  }
];

export { createCentralHubTemplate };
