import { type ExampleCollection } from "../example-content";
import { DOCS_URL, fragment, property, schema, select } from "./helpers";

// Knowledge base: owned and reviewed pages, search, and review with comments.
const createKnowledgeBaseTemplate = (): ExampleCollection[] => {
  const handbookSchema = schema([
    select("Status", ["Current", "Needs review"]),
    property("Owner", "people"),
    property("Last reviewed", "date"),
    fragment("Content")
  ]);

  return [
    {
      name: "Start here",
      entries: [
        {
          comments: [
            {
              quote: "who keeps it current",
              content: "This is a comment. Reply to it, then select Resolve when you're done."
            },
            {
              quote: "Ask your team to add one page each.",
              suggestion: "Ask each teammate to add the one page they explain most often.",
              content: "This is a suggestion. Accept it to change the text, or reject it."
            }
          ],
          mdx: `# Your knowledge base

A knowledge base works when people find the answer and trust it. Each page here has an **Owner** and a **Last reviewed** date, so readers see who keeps it current.

| Collection | For |
| --- | --- |
| [Team handbook](entry:/Team%20handbook/How%20we%20work) | How your team works, with onboarding inside |
| [Processes](entry:/Processes/Release%20process) | Step-by-step how-tos |

## Try it

- [ ] Search: press **Ctrl K** (**⌘ K** on a Mac). Type a question, such as "How do we release?", to get an answer with sources.
- [ ] Open the **Comments** panel. This page has a comment and a suggestion for you.
- [ ] Set yourself as the **Owner** of [How we work](entry:/Team%20handbook/How%20we%20work).
- [ ] Invite your team from **Settings → Members**, or select **Share** in the editor to send one page to someone outside it.

Ask your team to add one page each.

More: [Editor](${DOCS_URL}/writing/editor/), [Schemas](${DOCS_URL}/organizing-content/schemas/)
`
        }
      ]
    },
    {
      name: "Team handbook",
      schema: handbookSchema,
      collections: [
        {
          name: "Onboarding",
          entries: [
            {
              mdx: `# New member checklist

<Property name="Status" value="Current" />

<Fragment name="Content">
**Onboarding** is inside **Team handbook**, so its pages get the same fields.

- [ ] Read **How we work**.
- [ ] Get access to the tools in **Tools we use**.
- [ ] Meet your team.
</Fragment>
`
            }
          ]
        }
      ],
      entries: [
        {
          mdx: `# How we work

<Property name="Status" value="Needs review" />

<Fragment name="Content">
Write down how your team works, so people find the answer here and don't need to ask.

## Meetings

For example: a short planning meeting each Monday.

## Decisions

For example: write each decision down in this collection, with the reason.
</Fragment>
`
        },
        {
          mdx: `# Tools we use

<Property name="Status" value="Current" />

<Fragment name="Content">
| Tool | What for | Ask |
| --- | --- | --- |
| Andesine | Docs and team knowledge | The owner of the page |
| Your chat app | Quick questions | Your team channel |
| Your tracker | Tasks and bugs | Your lead |
</Fragment>
`
        }
      ]
    },
    {
      name: "Processes",
      entries: [
        {
          mdx: `# Release process

This collection has no schema: some pages don't need fields.

<Steps>
<Step title="Prepare">
Check that the changes are tested and reviewed.
</Step>
<Step title="Release">
Release, and tell the team in your chat app.
</Step>
<Step title="Check">
Watch the errors and the support inbox for an hour.
</Step>
</Steps>
`
        },
        {
          mdx: `# Incident response

<Callout type="warning" title="Something is down?">
Tell the team first, then fix. One person leads, and the others help.
</Callout>

1. Say in the team channel what is broken.
2. Pick a lead.
3. Write down what happened, after it's fixed.
`
        }
      ]
    }
  ];
};

export { createKnowledgeBaseTemplate };
