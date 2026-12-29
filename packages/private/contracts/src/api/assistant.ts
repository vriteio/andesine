import { eventIterator } from "@orpc/contract";
import {
  assistantCommandType,
  assistantContextType,
  assistantConversationType,
  assistantMessageType,
  assistantPromptKindType,
  assistantSavedCommandType,
  completionKindType,
  onboardingStepType
} from "../entities/assistant";
import { workspaceTemplateType } from "../entities/workspaces";
import { id } from "../primitives/id";
import * as z from "zod";
import { sessionContract } from "./base";

const conversationInputType = z.object({ id: id() });
const messagesType = z.array(assistantMessageType);
const assistantContract = {
  complete: sessionContract
    .route({ method: "POST", path: "/assistant/complete" })
    .input(
      z.object({
        entryID: id(),
        kind: completionKindType,
        title: z.string().max(1000),
        before: z.string().max(6000).describe("Text before the cursor"),
        after: z.string().max(2000).describe("Text after the cursor"),
        request: z
          .string()
          .max(100)
          .optional()
          .describe("With a blank for the subject, for the onboarding")
      })
    )
    .output(eventIterator(z.string())),
  prepareCompletion: sessionContract
    .route({ method: "POST", path: "/assistant/complete/prepare" })
    .input(
      z.object({
        entryID: id(),
        title: z.string().max(1000),
        headings: z.array(z.string().max(200)).max(20)
      })
    )
    .output(z.void()),
  savedCommands: sessionContract
    .route({ method: "GET", path: "/assistant/saved-commands" })
    .output(z.array(assistantSavedCommandType)),
  conversations: {
    list: sessionContract
      .route({ method: "GET", path: "/assistant/conversations" })
      .output(z.array(assistantConversationType)),
    get: sessionContract
      .route({ method: "GET", path: "/assistant/conversations/get" })
      .input(conversationInputType)
      .output(messagesType),
    /** The updates arrive as workspace events. */
    send: sessionContract
      .route({ method: "POST", path: "/assistant/conversations/send" })
      .input(
        z.object({
          id: id().optional().describe("Omit to start a conversation"),
          content: z.string().trim().min(1).max(5000),
          context: assistantContextType,
          clientID: z.string().max(100).describe("The tab that runs the commands"),
          commands: z.array(assistantCommandType).max(50)
        })
      )
      .output(
        messagesType.describe("The new request, its answer, and older messages that it changes")
      ),
    stop: sessionContract
      .route({ method: "POST", path: "/assistant/conversations/stop" })
      .input(conversationInputType)
      .output(z.void()),
    rewind: sessionContract
      .route({ method: "POST", path: "/assistant/conversations/rewind" })
      .input(z.object({ messageID: id().describe("The first request to remove") }))
      .output(z.void()),
    delete: sessionContract
      .route({ method: "DELETE", path: "/assistant/conversations" })
      .input(conversationInputType)
      .output(z.void()),
    completeCommand: sessionContract
      .route({ method: "POST", path: "/assistant/conversations/complete-command" })
      .input(z.object({ callID: z.uuid(), result: z.string().max(1000) }))
      .output(z.void()),
    applyProposal: sessionContract
      .route({ method: "POST", path: "/assistant/conversations/apply-proposal" })
      .input(z.object({ messageID: id() }))
      .output(assistantMessageType),
    dismissProposal: sessionContract
      .route({ method: "POST", path: "/assistant/conversations/dismiss-proposal" })
      .input(z.object({ messageID: id() }))
      .output(assistantMessageType)
  },
  onboarding: {
    get: sessionContract.route({ method: "GET", path: "/assistant/onboarding" }).output(
      z
        .object({
          template: workspaceTemplateType,
          steps: z.array(
            z.object({
              step: onboardingStepType,
              optional: z.boolean(),
              done: z.boolean(),
              prompted: z.boolean().describe("Whether the editor can still show its prompt")
            })
          )
        })
        .nullable()
    ),
    record: sessionContract
      .route({ method: "POST", path: "/assistant/onboarding/record" })
      .input(
        z.object({
          kind: assistantPromptKindType,
          action: z.enum(["shown", "accepted", "dismissed", "skipped"])
        })
      )
      .output(z.void()),
    restart: sessionContract
      .route({ method: "POST", path: "/assistant/onboarding/restart" })
      .output(z.void())
  }
};

export { assistantContract };
