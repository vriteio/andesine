import { type AssistantRunEvent } from "@andesine/contracts/events";
import { emitEvent, type EmitEvent } from "#backend/lib/messaging";

declare module "#backend/lib/messaging/events" {
  interface Events {
    [assistantRunEvent: `${string}:assistant-runs`]: AssistantRunEvent;
  }
}

const emitAssistantRunEvent: EmitEvent<{
  [workspaceID: string]: AssistantRunEvent;
}> = (workspaceID, event) => {
  emitEvent(`${workspaceID}:assistant-runs`, event);
};

export { emitAssistantRunEvent };
