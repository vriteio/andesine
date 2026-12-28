import { ORPCError } from "@orpc/server";
import { getActiveRun } from "#backend/lib/assistant/runs/active-runs";
import { resolveUserAuthorization } from "#backend/lib/auth/user-authorization";
import { type SessionData } from "#backend/lib/policy";

/** Resolved on each request, so a run stops when the member loses access. */
const getAssistantSessionData = async (token: string): Promise<SessionData> => {
  const run = getActiveRun(token);

  if (!run) throw new ORPCError("UNAUTHORIZED");

  const data = await resolveUserAuthorization({
    userID: run.userID,
    type: "session",
    headers: new Headers({ "x-workspace-id": run.workspaceID }),
    passive: true
  });

  if (data.session?.guest) throw new ORPCError("FORBIDDEN");

  return {
    ...data,
    id: `assistant:${run.assistant.runID}`,
    type: "assistant",
    assistant: run.assistant
  };
};

export { getAssistantSessionData };
