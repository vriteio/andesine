import { type AssistantSavedCommand, type WorkspaceTemplate } from "@andesine/contracts/entities";
import { AGENT_RULES_COLLECTION_NAME } from "./templates/central-hub";

interface AgentNote {
  path: string;
  mdx: string;
}

const AGENT_NOTES_PATH = "/.Agent";
const WORKSPACE_NOTES_PATH = `${AGENT_NOTES_PATH}/Workspace`;
const GENERAL_NOTE_NAME = "General";
const COMMANDS_NOTE_NAME = "Commands";
const COMMANDS_NOTE_PATH = `${AGENT_NOTES_PATH}/${COMMANDS_NOTE_NAME}`;
const DEFAULT_COMMANDS: AssistantSavedCommand[] = [
  {
    name: "Draft this entry",
    request:
      "Write a first draft of this entry from its title and the text that it has. If its goal isn't clear, ask me one question first."
  },
  { name: "Make it shorter", request: "Make this text shorter. Keep all facts." },
  {
    name: "Fix spelling and grammar",
    request: "Fix the spelling and grammar of this text. Change nothing else."
  }
];
const ONBOARDING_STEPS: Record<WorkspaceTemplate, string[]> = {
  docs: [
    "Ask what the product does, and who the docs are for.",
    "Help them write a page of their own.",
    "When a page is ready, offer to publish it, and to set up the docs site."
  ],
  knowledge_base: [
    "Ask who the knowledge base is for, then suggest the collections and their properties before any writing.",
    "Help them write the first page of their own.",
    "Show that they can ask questions about their content.",
    "When the first page is ready, suggest inviting the team."
  ],
  headless_cms: [
    "Ask what the site shows, then adapt the **Blog** schema to it.",
    "Help them write the first post of their own.",
    "When it is ready, offer to publish it, and to show how a site reads it with an API key."
  ],
  central_hub: [
    "Ask what AI tools get wrong about them, then help them write it as an entry in **Facts**.",
    `Help them write a rule for their agents in **${AGENT_RULES_COLLECTION_NAME}**.`,
    "Offer to connect an AI app, and to test one question."
  ],
  guide: [
    "Ask what they want to make: docs, a knowledge base, or content for a site.",
    "Suggest a first collection for it, with a schema if its entries need fields, then help them write the first entry.",
    "Show how to comment on an entry.",
    "Then show publishing or inviting people, as their goal needs."
  ]
};

const GENERAL_NOTE: AgentNote = {
  path: `${WORKSPACE_NOTES_PATH}/${GENERAL_NOTE_NAME}`,
  mdx: `# ${GENERAL_NOTE_NAME}

Rules and facts for agents that fit none of the other notes here. Agents read them before they write.

- Write short, plain sentences.
- Use one term for one thing.
`
};
const COMMANDS_NOTE: AgentNote = {
  path: COMMANDS_NOTE_PATH,
  mdx: `# ${COMMANDS_NOTE_NAME}

Requests to Ande that everybody in the workspace can reuse. They show below the field when you ask Ande in an entry. Each heading is a name, and the text below it is the request. Change them here, or ask Ande to save one.

${DEFAULT_COMMANDS.map(({ name, request }) => `## ${name}\n\n${request}`).join("\n\n")}
`
};
const AGENT_NOTES = [GENERAL_NOTE, COMMANDS_NOTE];

const formatOnboardingSteps = (template: WorkspaceTemplate): string => {
  return ONBOARDING_STEPS[template].map((step, index) => `${index + 1}. ${step}`).join("\n");
};

export {
  AGENT_NOTES,
  AGENT_NOTES_PATH,
  COMMANDS_NOTE,
  COMMANDS_NOTE_PATH,
  DEFAULT_COMMANDS,
  formatOnboardingSteps,
  GENERAL_NOTE_NAME,
  WORKSPACE_NOTES_PATH
};
export type { AgentNote };
