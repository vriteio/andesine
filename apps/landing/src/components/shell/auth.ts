import { createAuthClient } from "better-auth/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { setDiscardOnSignIn } from "./drafts";
import { createSignal } from "solid-js";

type Session = Awaited<ReturnType<typeof authClient.getSession>>["data"];

const HTTP_PROTOCOL = import.meta.env.PUBLIC_SECURE === "true" ? "https" : "http";
const API_HOST = import.meta.env.PUBLIC_API_HOST;
const APP_URL = `${HTTP_PROTOCOL}://${import.meta.env.PUBLIC_APP_HOST}`;
const GOOGLE_ENABLED = Boolean(API_HOST) && import.meta.env.PUBLIC_GOOGLE_AUTH_ENABLED === "true";
const GITHUB_ENABLED = Boolean(API_HOST) && import.meta.env.PUBLIC_GITHUB_AUTH_ENABLED === "true";
// As `authClient` in `apps/web/src/lib/api/client.ts`.
const authClient = createAuthClient({
  baseURL: `${HTTP_PROTOCOL}://${API_HOST}`,
  basePath: "/auth",
  plugins: [emailOTPClient(), passkeyClient()]
});
const [signedIn, setSignedIn] = createSignal(false);

let session: Session = null;
let sessionCheck: Promise<boolean> | undefined;

const readSession = async (): Promise<boolean> => {
  const { data } = await authClient.getSession();

  session = data;
  // Signed out here, a sign-in that left for its provider was cancelled.
  if (!data?.session) setDiscardOnSignIn(false);

  return setSignedIn(Boolean(data?.session));
};
// Once per page load, as the session cookie is HTTP-only.
const checkSession = (): Promise<boolean> => {
  sessionCheck ??= API_HOST ? readSession().catch(() => false) : Promise.resolve(false);

  return sessionCheck;
};
// A sign-in cancelled or failed at its provider comes back with an `error` parameter.
const takeProviderError = (): boolean => {
  const url = new URL(location.href);
  const failed = url.searchParams.has("error");

  url.searchParams.delete("error");
  url.searchParams.delete("error_description");
  if (failed) history.replaceState(history.state, "", url);

  return failed;
};
// As `validateEmail` in `apps/web/src/lib/validation/validate.ts`, simplified.
const validateEmail = (input: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);
// As the app's `redirectAfterAuth`, to the app's URL; a fresh sign-in reads its new session.
const redirectAfterAuth = async (): Promise<void> => {
  const data = signedIn() ? session : (await authClient.getSession()).data;
  const workspaceID =
    data?.user && "currentWorkspaceID" in data.user && data.user.currentWorkspaceID;

  if (!data?.session) return location.assign(`${APP_URL}/auth/sign-in`);

  location.assign(`${APP_URL}${workspaceID ? `/${workspaceID}/` : "/new-workspace"}`);
};

export {
  APP_URL,
  authClient,
  checkSession,
  GITHUB_ENABLED,
  GOOGLE_ENABLED,
  redirectAfterAuth,
  signedIn,
  takeProviderError,
  validateEmail
};
