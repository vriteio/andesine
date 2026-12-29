import { toUUID } from "@andesine/contracts/primitives";
import { assistantPrompts } from "@andesine/server/database";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { getViewerID, isAdminAuthorization, withAuthorization } from "#backend/lib/policy";

const restartOnboarding = withAuthorization<object>({}, async ({ auth, database }) => {
  const viewerID = getViewerID(auth);

  if (!viewerID || !isAdminAuthorization(auth)) throw new ORPCError("FORBIDDEN");

  const membershipID = toUUID(viewerID);

  await database.delete(assistantPrompts).where(eq(assistantPrompts.membershipID, membershipID));
  await database.insert(assistantPrompts).values({ membershipID, kind: "checklist" });
});

export { restartOnboarding };
