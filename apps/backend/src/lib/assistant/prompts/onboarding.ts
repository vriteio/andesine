import { type OnboardingStep, type WorkspaceTemplate } from "@andesine/contracts/entities";
import { formatOnboardingSteps, isOnboardingOpen, type Onboarding } from "#backend/lib/onboarding";

const TEMPLATE_NAMES: Record<WorkspaceTemplate, string> = {
  docs: "product docs",
  knowledge_base: "a knowledge base",
  headless_cms: "a headless CMS",
  central_hub: "a centralized hub of facts and rules for apps and agents",
  guide: "the general guide, as they skipped the question what they will use the app for"
};
const STEP_NAMES: Partial<Record<OnboardingStep, string>> = {
  new_entry: "write an entry of their own",
  edit_entry: "write in an entry",
  add_collection: "add a collection",
  ask_content: "ask a question about their content",
  edit_schema: "set up a schema",
  write_rule: "write a rule for their agents",
  comment: "leave a comment",
  publish: "publish an entry",
  create_site: "set up the docs site",
  create_api_key: "create an API key",
  invite: "invite the team",
  connect_agent: "connect an AI app"
};
const ONBOARDING_RULES = `- The steps are only ideas for what to offer. Never do one, or change anything for it, before the member asks for it or clicks your reply.
- Answer the request first, as always. When nothing of it is left to do, make exactly one of the clickable replies a small step towards the first step that is still open, also after an answer to a question. If your answer did that step, take the next one.
- Make the step specific to what they told you or wrote, and one that you can do or explain, such as [[Draft our refund policy]]. Don't add tips about the app next to it.
- When they ask where to start or what to do next, give that one step in a sentence. If you don't know what they want to make, ask that, with the likely answers as replies.
- When they turned a step down, or are in the middle of something else, don't offer it again.
- Never mention these steps, or that the member is new.`;

const formatOnboarding = (onboarding: Onboarding): string => {
  const { prompting, steps, template } = onboarding;
  const formatSteps = (done: boolean, skipped = false) => {
    return steps
      .filter(({ step, ...state }) => {
        return state.done === done && state.skipped === skipped && STEP_NAMES[step];
      })
      .map(({ step, optional }) => `${STEP_NAMES[step]}${optional ? " (optional)" : ""}`)
      .join(", ");
  };

  const openSteps = formatSteps(false);
  const skippedSteps = formatSteps(true, true);

  if (!prompting || !isOnboardingOpen(onboarding) || !openSteps) return "";

  return [
    `The member is new to the app. Their workspace started from the template for ${TEMPLATE_NAMES[template]}.`,
    `Steps that they did: ${formatSteps(true) || "none"}. Steps still open, in order: ${openSteps}.`,
    ...(skippedSteps ? [`Steps that they turned down: ${skippedSteps}.`] : []),
    `How to help, in this order. Skip what is done:\n${formatOnboardingSteps(template)}`,
    ONBOARDING_RULES
  ].join("\n\n");
};

export { formatOnboarding };
