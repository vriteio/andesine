import { assistantMessageType } from "../entities/assistant";
import { id } from "../primitives/id";
import * as z from "zod";

const assistantRunEventType = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("assistant-run:update"),
    data: z.object({ threadID: id(), entryID: id(), running: z.boolean() })
  }),
  z.object({
    action: z.literal("assistant-message:update"),
    recipientID: id().describe("The member of the conversation; only they get the event"),
    data: assistantMessageType
  }),
  z.object({
    action: z.literal("assistant-command:run"),
    recipientID: id(),
    data: z.object({
      clientID: z.string().describe("The tab that runs the command"),
      callID: z.uuid(),
      command: z.string(),
      input: z.string().optional()
    })
  })
]);
type AssistantRunEvent = z.infer<typeof assistantRunEventType>;
export { assistantRunEventType };
export type { AssistantRunEvent };
