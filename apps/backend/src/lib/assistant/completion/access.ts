import { workspaces, type DatabaseTransaction as Database } from "@andesine/server/database";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { getViewerID, type SessionData } from "#backend/lib/policy";
import { isAssistantConfigured } from "../model";

const assertCompletionAccess = async (
  auth: SessionData,
  database: Database,
  workspaceID: string
): Promise<string> => {
  const memberID = getViewerID(auth);
  const [workspace] = await database
    .select({ assistantEnabled: workspaces.assistantEnabled })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceID));

  if (!memberID || !isAssistantConfigured || !workspace?.assistantEnabled) {
    throw new ORPCError("FORBIDDEN", { message: "The assistant isn't available" });
  }

  return memberID;
};

export { assertCompletionAccess };
