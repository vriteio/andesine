import { toMembershipID, toUUID } from "@andesine/contracts/primitives";
import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "#backend/lib/config";

const signMembership = (membershipID: string): string => {
  return createHmac("sha256", config.SECRET)
    .update(`notifications-unsubscribe.${membershipID}`)
    .digest("base64url");
};
/** Link that turns the membership's notification emails off: the API's one-click URL, or the app's page. */
const createUnsubscribeURL = (membershipID: string, baseURL: string): string => {
  const id = toMembershipID(membershipID);
  const url = new URL("/notifications/unsubscribe", baseURL);

  url.searchParams.set("token", `${id}.${signMembership(id)}`);

  return url.toString();
};
/** The membership (UUID) of a valid token, or null. */
const verifyUnsubscribeToken = (token: string): string | null => {
  const [id, signature = ""] = token.split(".");
  const expected = Buffer.from(signMembership(id));
  const received = Buffer.from(signature);
  const isValid = expected.length === received.length && timingSafeEqual(expected, received);

  return isValid ? toUUID(id) : null;
};

export { createUnsubscribeURL, verifyUnsubscribeToken };
