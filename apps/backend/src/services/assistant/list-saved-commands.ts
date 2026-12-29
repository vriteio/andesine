import { type AssistantSavedCommand } from "@andesine/contracts/entities";
import { ORPCError } from "@orpc/server";
import { parseSavedCommands } from "#backend/lib/assistant";
import { COMMANDS_NOTE_PATH, DEFAULT_COMMANDS } from "#backend/lib/onboarding";
import { type SessionData } from "#backend/lib/policy";
import { Entries } from "#backend/services/entries";

interface ListSavedCommandsInput {
  auth: SessionData;
}

const listSavedCommands = async ({
  auth
}: ListSavedCommandsInput): Promise<AssistantSavedCommand[]> => {
  try {
    const { blocks = [] } = await Entries.get({ auth, path: COMMANDS_NOTE_PATH, format: "blocks" });

    return parseSavedCommands(blocks);
  } catch (error) {
    if (error instanceof ORPCError && error.code === "NOT_FOUND") return DEFAULT_COMMANDS;

    throw error;
  }
};

export { listSavedCommands };
