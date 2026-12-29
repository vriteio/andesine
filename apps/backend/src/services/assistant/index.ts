import { complete } from "./complete";
import { listSavedCommands } from "./list-saved-commands";
import { prepareCompletion } from "./prepare-completion";
import { completeCommand } from "./conversations/complete-command";
import { deleteConversation } from "./conversations/delete";
import { getConversation } from "./conversations/get";
import { listConversations } from "./conversations/list";
import { rewindConversation } from "./conversations/rewind";
import { sendMessage } from "./conversations/send";
import { stopConversation } from "./conversations/stop";
import { getOnboarding } from "./onboarding/get";
import { recordPrompt } from "./onboarding/record";
import { restartOnboarding } from "./onboarding/restart";
import { applyProposal } from "./proposals/apply";
import { applyInConversation } from "./proposals/apply-in-conversation";
import { dismissProposal } from "./proposals/dismiss";
import { dismissInConversation } from "./proposals/dismiss-in-conversation";
import { executeRun } from "./runs/execute";
import { startRun } from "./runs/start";

const Assistant = {
  complete,
  listSavedCommands,
  prepareCompletion,
  conversations: {
    completeCommand,
    delete: deleteConversation,
    get: getConversation,
    list: listConversations,
    rewind: rewindConversation,
    send: sendMessage,
    stop: stopConversation
  },
  onboarding: {
    get: getOnboarding,
    record: recordPrompt,
    restart: restartOnboarding
  },
  proposals: {
    apply: applyProposal,
    applyInConversation,
    dismiss: dismissProposal,
    dismissInConversation
  },
  runs: {
    execute: executeRun,
    start: startRun
  }
};

export { Assistant };
