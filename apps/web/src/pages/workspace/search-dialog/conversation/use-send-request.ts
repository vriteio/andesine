import type { AssistantContext } from "@andesine/contracts/entities";
import { useConversation } from "#web/context/conversation";
import { toAssistantCommands, useCommands } from "../commands";

const useSendRequest = () => {
  const conversation = useConversation();
  const getCommands = useCommands();

  return (content: string, updated?: AssistantContext) => {
    const isBusy = conversation.sending() || (updated && conversation.running());

    if (!content || isBusy) return;

    void conversation.send(content, toAssistantCommands(getCommands()), updated);
  };
};

export { useSendRequest };
