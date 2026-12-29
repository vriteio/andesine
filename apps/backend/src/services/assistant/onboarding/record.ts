import { type AssistantPromptKind } from "@andesine/contracts/entities";
import { assistantPrompts } from "@andesine/server/database";
import { toUUID } from "@andesine/contracts/primitives";
import { and, eq, isNull } from "drizzle-orm";
import { capture } from "#backend/lib/analytics";
import {
  getUserAuthorization,
  getViewerID,
  type SessionData,
  withAuthorization
} from "#backend/lib/policy";

interface RecordPromptInput {
  kind: AssistantPromptKind;
  action: PromptAction;
}

type PromptAction = "shown" | "accepted" | "dismissed" | "skipped";

const trackPrompt = (auth: SessionData, kind: AssistantPromptKind, action: PromptAction): void => {
  capture(`assistant_prompt_${action}`, {
    userID: getUserAuthorization(auth)?.userID,
    workspaceID: auth.workspaceID,
    properties: { kind, surface: kind === "checklist" ? "help" : "placeholder" }
  });
};
const recordPrompt = withAuthorization<RecordPromptInput, undefined>(
  {},
  async ({ auth, database, input }) => {
    const { action, kind } = input;
    const viewerID = getViewerID(auth);

    if (!viewerID) return;

    const membershipID = toUUID(viewerID);
    const now = new Date();
    const inserted = await database
      .insert(assistantPrompts)
      .values({ membershipID, kind })
      .onConflictDoNothing()
      .returning({ kind: assistantPrompts.kind });

    if (action === "shown") {
      if (inserted.length) trackPrompt(auth, kind, action);

      return;
    }

    const [answered] = await database
      .update(assistantPrompts)
      .set({
        ...(action !== "dismissed" && { acceptedAt: now }),
        ...(action !== "accepted" && { dismissedAt: now })
      })
      .where(
        and(
          eq(assistantPrompts.membershipID, membershipID),
          eq(assistantPrompts.kind, kind),
          isNull(assistantPrompts.acceptedAt),
          action === "dismissed" ? isNull(assistantPrompts.dismissedAt) : undefined
        )
      )
      .returning({ kind: assistantPrompts.kind });

    if (answered && action !== "skipped") trackPrompt(auth, kind, action);
  }
);

export { recordPrompt };
