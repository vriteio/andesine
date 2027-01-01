import type { OnboardingStep, WorkspaceTemplate } from "@andesine/contracts/entities";
import { ASSISTANT_PROFILE } from "./data/people";

interface TemplateTexts {
  question: string;
  reply: string;
  request: string;
  subject: string;
  schemaCollection?: string;
}
interface PromptInput {
  step: OnboardingStep;
  previousStep?: OnboardingStep;
  template: WorkspaceTemplate;
  isDesktop: boolean;
}
interface PromptTextInput extends PromptInput {
  assistantAvailable: boolean;
  replied: boolean;
  atTextEnd?: boolean;
  isInList?: boolean;
}

type ChecklistStep = Exclude<OnboardingStep, "invite">;

const BLANK = "___";
const STEP_LABELS: Record<ChecklistStep, string> = {
  write_line: "Write a line in the editor",
  accept_suggestion: "Accept a text suggestion",
  add_block: "Add a block with /",
  ask_assistant: `Ask ${ASSISTANT_PROFILE.name}`,
  open_palette: "Search and run commands",
  new_entry: "Create your own entry",
  edit_entry: "Write in your entry",
  add_collection: "Add a collection",
  ask_content: "Ask your content a question",
  edit_schema: "Set up a schema",
  write_rule: "Write a rule for AI tools",
  comment: "Leave a comment",
  publish: "Publish an entry",
  create_site: "Create your docs site",
  create_api_key: "Create an API key",
  connect_agent: "Connect an AI app"
};
const STEP_REPLIES: Partial<Record<OnboardingStep, string>> = {
  accept_suggestion: "Nice, that saves typing.",
  add_block: "Block added.",
  ask_assistant: `${ASSISTANT_PROFILE.name} is there anytime.`,
  open_palette: "That's the quickest way around.",
  new_entry: "Your entry is ready.",
  edit_entry: "Good start.",
  add_collection: "Your collection is ready.",
  ask_content: "Ask like that anytime.",
  edit_schema: "Your fields are set.",
  write_rule: "AI tools will follow that.",
  comment: "Comment added.",
  publish: "Your entry is live."
};
const TEMPLATE_TEXTS: Record<WorkspaceTemplate, TemplateTexts> = {
  docs: {
    question: "What does your product do?",
    reply: "Good to know.",
    request: `outline the docs for ${BLANK}`,
    subject: "our product"
  },
  knowledge_base: {
    question: "Who is this knowledge base for?",
    reply: "Good to know.",
    request: `plan the collections for ${BLANK}`,
    subject: "this knowledge base",
    schemaCollection: "Team handbook"
  },
  headless_cms: {
    question: "What will your site show?",
    reply: "Sounds good.",
    request: `fit the Blog fields to ${BLANK}`,
    subject: "our site",
    schemaCollection: "Blog"
  },
  central_hub: {
    question: "What do AI tools get wrong about you?",
    reply: "Good one to set straight.",
    request: `write the facts about ${BLANK}`,
    subject: "our company"
  },
  guide: {
    question: "What do you want to make?",
    reply: "Good place to start.",
    request: `plan a collection for ${BLANK}`,
    subject: "my project"
  }
};

const getReply = ({ previousStep, template }: PromptInput): string | undefined => {
  if (previousStep === "write_line") return TEMPLATE_TEXTS[template].reply;

  return previousStep && STEP_REPLIES[previousStep];
};
const getEnterText = (isInList = false): string => (isInList ? "Press Enter twice" : "Press Enter");
const getPromptText = (input: PromptTextInput): string => {
  const { assistantAvailable, atTextEnd, isInList, step, template } = input;
  const isApple = /Mac|iPhone|iPad/.test(navigator.userAgent);
  const mod = isApple ? "⌘" : "Ctrl ";
  const { name } = ASSISTANT_PROFILE;
  const { question } = TEMPLATE_TEXTS[template];
  const pressEnter = getEnterText(isInList);
  const texts: Record<OnboardingStep, string> = {
    write_line: atTextEnd
      ? `This is the editor. ${question} ${pressEnter} here, and write it in one line`
      : `This is the editor. ${question} Write it in one line`,
    accept_suggestion: `Write a few words, then pause. ${name} suggests the rest, and Tab accepts it`,
    add_block: atTextEnd
      ? `${pressEnter} here for a new line, then type / to add a list, an image or a table`
      : "Type / to add a list, an image or a table",
    ask_assistant: atTextEnd
      ? `${pressEnter} here for a new line, then type / to ask ${name} for help`
      : `Ask ${name} for help from the / menu`,
    open_palette: assistantAvailable
      ? `Press ${mod}K to search, run a command or ask ${name}`
      : `Press ${mod}K to search or run a command`,
    new_entry: `Press ${mod}E for a new entry, or use + in the side panel`,
    edit_entry: "Open your new entry in the side panel, and write its first line",
    add_collection: `Press ${isApple ? "⌘⇧C" : "Ctrl Shift C"} for a new collection, to group your entries`,
    ask_content: `Press ${mod}K, and ask a question about your content`,
    edit_schema: "Open the menu of a collection, and pick Add schema to give its entries fields",
    write_rule:
      "Add an entry to Agent rules in the side panel, on how AI tools should work for you",
    comment: "Select some text, and pick the comment button to discuss it",
    // Only for mobile, as desktop has a pop-up.
    publish:
      template === "guide"
        ? "Swipe a collection in Explorer to the left, and pick Enable publishing to publish its entries"
        : `Open an entry from ${template === "docs" ? "Docs" : "Blog"} in Explorer, tap the three dots at the top, then its publishing status`,
    create_site:
      "Open the menu of Docs in the side panel, and pick Andesine Pages to create your docs site",
    create_api_key: "Create an API key in Settings, so your site can read this content",
    invite: `Working with a team? Press ${mod}K, and pick Invite member`,
    connect_agent: "Connect an AI app to your content. The guide is in Help"
  };
  const mobileTexts: Partial<Record<OnboardingStep, string>> = {
    accept_suggestion: `Write a few words, then pause. ${name} suggests the rest. Swipe right on it to accept`,
    add_block: atTextEnd
      ? `${pressEnter} here for a new line, then tap + to add a list, an image or a table`
      : "Tap + to add a list, an image or a table",
    ask_assistant: atTextEnd
      ? `${pressEnter} here for a new line, then tap + to ask ${name} for help`
      : `Tap + to ask ${name} for help`,
    open_palette: assistantAvailable
      ? `Tap Search at the bottom to find content, run a command or ask ${name}`
      : "Tap Search at the bottom to find content or run a command",
    new_entry: "Open Explorer at the bottom, and tap + for a new entry",
    edit_entry: "Open your new entry in Explorer, and write its first line",
    add_collection:
      "Open Explorer at the bottom, and tap + for a new collection, to group your entries",
    ask_content: "Tap Search at the bottom, and ask a question about your content",
    edit_schema:
      "Swipe a collection in Explorer to the left, and pick Add schema to give its entries fields",
    write_rule: "Add an entry to Agent rules in Explorer, on how AI tools should work for you",
    create_site:
      "Swipe Docs in Explorer to the left, and pick Andesine Pages to create your docs site",
    invite: "Working with a team? Tap Search at the bottom, and pick Invite member"
  };
  const text = (!input.isDesktop && mobileTexts[step]) || texts[step];
  const reply = input.replied ? undefined : getReply(input);

  return reply ? `${reply} ${text}` : text;
};
const getStartText = (template: WorkspaceTemplate): string => {
  const { question } = TEMPLATE_TEXTS[template];

  return `${question} Write it in one line, and ${ASSISTANT_PROFILE.name} shows you what's next.`;
};
const getEmptyEntryText = (input: PromptInput, assistantAvailable: boolean): string => {
  const reply = getReply(input);
  const text = assistantAvailable
    ? `Write your first line here, or ${input.isDesktop ? "type /" : "tap +"} to ask ${ASSISTANT_PROFILE.name} for a draft`
    : "Write your first line here";

  return reply ? `${reply} ${text}` : text;
};
const getNextText = (step: OnboardingStep): string | undefined => {
  const texts: Partial<Record<OnboardingStep, string>> = {
    accept_suggestion: `and let's have ${ASSISTANT_PROFILE.name} finish your next line`,
    add_block: "and let's add more than text",
    ask_assistant: `and let's get ${ASSISTANT_PROFILE.name} to help`,
    open_palette: "to see how to find anything here",
    new_entry: "and let's start an entry of your own",
    edit_entry: "and let's write in your new entry",
    add_collection: "and let's give your entries a place",
    ask_content: "and let's ask your content a question",
    edit_schema: "and let's set the fields of your content",
    write_rule: "and let's add a rule for AI tools",
    comment: "to see how to discuss it",
    publish: "and let's publish an entry",
    create_site: "and let's put it on a site",
    create_api_key: "to see how your site can read it",
    invite: "and let's bring in your team",
    connect_agent: "and let's connect an AI app"
  };

  return texts[step];
};
const joinNextText = (keyText: string, next: string): string => {
  return `${keyText}${next.startsWith("and") ? "," : ""} ${next}`;
};
const getBlockText = (step: OnboardingStep, isNextItem: boolean): string => {
  const next = getNextText(step);

  if (isNextItem && next) return joinNextText("Press Enter again", next);

  return `${STEP_REPLIES.add_block} Write something in it, or press Enter to go on`;
};
const getPromptHint = (
  input: PromptInput,
  repliedToBlock: boolean,
  isInList: boolean
): string | undefined => {
  const next = getNextText(input.step);
  const reply = (!repliedToBlock && getReply(input)) || "Looks good.";

  return next && `${reply} ${joinNextText(getEnterText(isInList), next)}`;
};

export {
  BLANK,
  getBlockText,
  getEmptyEntryText,
  getPromptHint,
  getPromptText,
  getStartText,
  STEP_LABELS,
  TEMPLATE_TEXTS
};
export type { ChecklistStep };
