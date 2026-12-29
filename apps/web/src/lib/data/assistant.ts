import { query } from "@solidjs/router";
import { client } from "#web/lib/api";

const conversationsQuery = query(
  // The workspace is part of the key.
  async (_workspaceID: string) => {
    try {
      return await client.assistant.conversations.list();
    } catch (error) {
      console.error("Failed to load the conversations", error);

      return [];
    }
  },
  "assistant-conversations"
);
const savedCommandsQuery = query(async (_workspaceID: string) => {
  try {
    return await client.assistant.savedCommands();
  } catch (error) {
    console.error("Failed to load the saved commands", error);

    return [];
  }
}, "assistant-saved-commands");

export { conversationsQuery, savedCommandsQuery };
