import { createClient } from "@andesine/sdk";
import { type CommentProposalData } from "@andesine/server/database";
import { type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { config } from "#backend/lib/config";
import { type SessionData } from "#backend/lib/policy";
import { connectMCPClient, getResultText } from "../tools/connect";
import { getSchemaHash, PROPOSAL_TOOLS } from "./recorder";

interface ApplyChangesInput {
  auth: SessionData;
  proposal: CommentProposalData;
  cookie: string;
  fetch: typeof fetch;
  save(): Promise<unknown>;
}

const FAILURE_MESSAGE = "Something went wrong. Ask for the changes again.";
const STALE_SCHEMA_MESSAGE = "The schema changed after this proposal. Ask for the changes again.";

const getErrorMessage = (result: CallToolResult): string => {
  return (
    getResultText(result)
      .split("\n")[0]
      .replace(/^[A-Z_]+: /, "") || FAILURE_MESSAGE
  );
};
const hasStaleSchema = async (
  client: ReturnType<typeof createClient>,
  { changes }: CommentProposalData
): Promise<boolean> => {
  for (const { item, schemaHash } of changes) {
    const isCompared = item && schemaHash !== undefined;

    if (isCompared && (await getSchemaHash(client, item.id)) !== schemaHash) return true;
  }

  return false;
};
/** Applies in order; a failure ends the proposal. */
const applyChanges = async (input: ApplyChangesInput): Promise<void> => {
  const { auth, proposal, save } = input;
  const api = createClient({
    baseURL: config.PUBLIC_API_URL,
    fetch: input.fetch,
    // Not a key from the environment.
    apiKey: "",
    headers: { "cookie": input.cookie, "x-workspace-id": auth.workspaceID }
  });

  try {
    if (await hasStaleSchema(api, proposal)) {
      proposal.error = STALE_SCHEMA_MESSAGE;
      proposal.state = "failed";
      await save();

      return;
    }

    const client = await connectMCPClient({
      client: api,
      workspaceID: auth.workspaceID,
      identity: { type: "session", user: { id: auth.session!.userID, name: "", email: "" } },
      tools: PROPOSAL_TOOLS
    });

    try {
      for (const change of proposal.changes) {
        const result = (await client.callTool({
          name: change.tool,
          arguments: change.input
        })) as CallToolResult;

        if (result.isError) {
          proposal.error = getErrorMessage(result);
          break;
        }

        change.done = true;
        await save();
      }
    } finally {
      await client.close();
    }
  } catch (error) {
    console.error("Failed to apply a proposal", { error });
    proposal.error = FAILURE_MESSAGE;
  }

  proposal.state = proposal.changes.every(({ done }) => done) ? "applied" : "failed";
  await save();
};

export { applyChanges };
