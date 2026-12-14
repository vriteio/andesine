import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { getUserAuthorization, type SessionData } from "#backend/lib/policy";

/** The signed-in person's membership (UUID); API keys aren't a person. */
const getRecipientID = (auth: SessionData): string => {
  const memberID = getUserAuthorization(auth)?.memberID;

  if (!memberID) {
    throw new ORPCError("FORBIDDEN", {
      message: "Notifications are for signed-in people",
      data: { hints: ["Sign in with OAuth or the CLI instead of an API key."] }
    });
  }

  return toUUID(memberID);
};

export { getRecipientID };
