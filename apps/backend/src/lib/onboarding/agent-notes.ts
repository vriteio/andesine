import { type WorkspaceTemplate } from "@andesine/contracts/entities";
import { type ExampleEntry } from "./example-content";

const AGENT_NOTES_PATH = "/.Agent";
const TEMPLATES_GOAL =
  "After the first own entry, show **New from template** and **.Templates**, and that a block selection can be saved as a template.";

const ONBOARDING_GOALS: Record<WorkspaceTemplate, string[]> = {
  docs: [
    "Ask who reads the docs, then rewrite the template pages in **Docs** for them.",
    "Help them write the first own page in **Docs > Getting started**.",
    TEMPLATES_GOAL,
    "After the first publish, give the site URL and offer to connect an agent."
  ],
  knowledge_base: [
    "Ask what the team does, then suggest the collections and their properties before any writing.",
    "Help them write the first own page in **Team handbook** or **Processes**.",
    TEMPLATES_GOAL,
    "When the first own page is done, suggest inviting the team."
  ],
  headless_cms: [
    "Ask what the site shows, then adapt the **Blog** and **Changelog** schemas.",
    "Help them write the first post, and show how the API reads it.",
    TEMPLATES_GOAL,
    "After the first publish, offer an example request for their framework."
  ],
  central_hub: [
    "Ask which facts agents get wrong, then add them to **Facts**.",
    "Help them write the rules for their agents in **Agent rules**.",
    TEMPLATES_GOAL,
    "Offer to connect an agent through MCP and test one question."
  ],
  guide: [
    "Ask what they want to make: docs, a knowledge base, or content for a site.",
    "Suggest a first collection for it, then help them write the first entry.",
    "After the first entry, show publishing or sharing, as their goal needs."
  ]
};

const WORKSPACE_NOTE: ExampleEntry = {
  mdx: `# Workspace

Notes for agents that work in this workspace. Edit them like any entry; agents read them before they write.

## Audience

Who reads the content, and what they already know.

## Style

- Write short, plain sentences.
- Use the terms below, and no others for the same thing.

## Terms

## Rules

What agents must and must not do here.
`
};

const createOnboardingNote = (template: WorkspaceTemplate): ExampleEntry => {
  return {
    mdx: `# Onboarding

What to offer a person who is new to this workspace, in this order. Offer one step at a time, and skip the steps that are done.

${ONBOARDING_GOALS[template].map((goal, index) => `${index + 1}. ${goal}`).join("\n")}

Remove this entry when the workspace is set up.
`
  };
};
/** The `.Agent` entries of a new workspace, first entry first. */
const createAgentNotes = (template: WorkspaceTemplate): ExampleEntry[] => {
  return [WORKSPACE_NOTE, createOnboardingNote(template)];
};

export { AGENT_NOTES_PATH, createAgentNotes };
