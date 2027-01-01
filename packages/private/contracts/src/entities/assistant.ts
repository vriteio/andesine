import { id } from "../primitives/id";
import { commentProposalType } from "./comments";
import * as z from "zod";

const onboardingStepType = z.enum([
  "write_line",
  "accept_suggestion",
  "add_block",
  "ask_assistant",
  "open_palette",
  "new_entry",
  "edit_entry",
  "add_collection",
  "ask_content",
  "edit_schema",
  "write_rule",
  "comment",
  "publish",
  "create_site",
  "create_api_key",
  "invite",
  "connect_agent"
]);
const assistantPromptKindType = z.enum([...onboardingStepType.options, "checklist", "self_guided"]);
const completionKindType = z.enum([
  "empty_entry",
  "section",
  "paragraph",
  "heading",
  "list_item",
  "table_cell",
  "field",
  "continue",
  "onboarding"
]);

const assistantContextType = z.object({
  entryID: id().optional().describe("The open entry"),
  selection: z.string().max(5000).optional().describe("Selected text of the open entry"),
  blockIDs: z
    .array(z.string().max(100))
    .max(100)
    .optional()
    .describe("Blocks of the open entry that the request is about"),
  isUpdate: z
    .boolean()
    .optional()
    .describe("Continues the last request, so the new answer replaces the last one in the app")
});
const assistantChangeType = z.object({
  tool: z.string().describe("MCP tool that made the change"),
  id: id().describe("The changed entry or the new collection"),
  versionID: id().nullable().describe("Version from before the change, or null for a new item")
});
const assistantMessageType = z.object({
  id: id(),
  conversationID: id(),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  context: assistantContextType.nullable().describe("What the member asked about"),
  state: z
    .enum(["running", "done", "failed", "limited", "stopped"])
    .describe("Limited when the workspace has no AI credits left for the answer"),
  steps: z
    .array(z.string())
    .describe(
      'What the run did, in order, as "Label" or "Label: target"; IDs stand for the names of items'
    ),
  title: z.string().nullable().describe("Names the steps; null without steps, or until it's ready"),
  changes: z.array(assistantChangeType),
  proposal: commentProposalType.nullable().describe("Changes that wait for the member"),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable().describe("When the answer ended; null for a request")
});
const assistantConversationType = z.object({
  id: id(),
  title: z.string(),
  preview: z.string().describe("Start of the last answer, as plain text"),
  entryIDs: z.array(id()).describe("Entries that were open at its requests"),
  updatedAt: z.iso.datetime()
});
const assistantSavedCommandType = z.object({
  name: z.string(),
  request: z.string()
});
const assistantCommandType = z.object({
  id: z.string().max(50),
  description: z.string().max(300),
  input: z.string().max(300).optional().describe("What its input is, for a command that has one")
});

type OnboardingStep = z.infer<typeof onboardingStepType>;
type AssistantPromptKind = z.infer<typeof assistantPromptKindType>;
type AssistantContext = z.infer<typeof assistantContextType>;
type AssistantChange = z.infer<typeof assistantChangeType>;
type AssistantMessage = z.infer<typeof assistantMessageType>;
type AssistantConversation = z.infer<typeof assistantConversationType>;
type AssistantCommand = z.infer<typeof assistantCommandType>;
type AssistantSavedCommand = z.infer<typeof assistantSavedCommandType>;
type CompletionKind = z.infer<typeof completionKindType>;

export {
  assistantCommandType,
  assistantContextType,
  assistantConversationType,
  assistantMessageType,
  assistantPromptKindType,
  assistantSavedCommandType,
  completionKindType,
  onboardingStepType
};
export type {
  AssistantChange,
  AssistantCommand,
  AssistantContext,
  AssistantConversation,
  AssistantMessage,
  AssistantSavedCommand,
  AssistantPromptKind,
  CompletionKind,
  OnboardingStep
};
