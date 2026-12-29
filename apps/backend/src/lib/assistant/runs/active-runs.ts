import { randomUUID } from "node:crypto";
import { type AssistantAuthorization } from "#backend/lib/policy";

interface ActiveRun {
  workspaceID: string;
  userID: string;
  assistant: AssistantAuthorization;
}

const ASSISTANT_TOKEN_PREFIX = "and_run_";
// In-process only: tokens work while the run is active.
const activeRuns = new Map<string, ActiveRun>();

const isAssistantToken = (token: string): boolean => token.startsWith(ASSISTANT_TOKEN_PREFIX);
const openRun = (run: ActiveRun): string => {
  const token = `${ASSISTANT_TOKEN_PREFIX}${randomUUID()}`;

  activeRuns.set(token, run);

  return token;
};
const getActiveRun = (token: string): ActiveRun | undefined => activeRuns.get(token);
const closeRun = (token: string): void => {
  activeRuns.delete(token);
};

export { closeRun, getActiveRun, isAssistantToken, openRun };
export type { ActiveRun };
