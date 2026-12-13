import { createAuthClient } from "better-auth/client";
import { createSignal } from "solid-js";

type Session = Awaited<ReturnType<typeof authClient.getSession>>["data"];

const HTTP_PROTOCOL = import.meta.env.PUBLIC_SECURE === "true" ? "https" : "http";
const API_HOST = import.meta.env.PUBLIC_API_HOST;
const APP_URL = `${HTTP_PROTOCOL}://${import.meta.env.PUBLIC_APP_HOST}`;
// As `authClient` in `apps/web/src/lib/api/client.ts`, to read the session.
const authClient = createAuthClient({
  baseURL: `${HTTP_PROTOCOL}://${API_HOST}`,
  basePath: "/auth"
});
const [signedIn, setSignedIn] = createSignal(false);

let session: Session = null;
let sessionCheck: Promise<boolean> | undefined;

const readSession = async (): Promise<boolean> => {
  const { data } = await authClient.getSession();

  session = data;

  return setSignedIn(Boolean(data?.session));
};
// Once per page load, as the session cookie is HTTP-only.
const checkSession = (): Promise<boolean> => {
  sessionCheck ??= API_HOST ? readSession().catch(() => false) : Promise.resolve(false);

  return sessionCheck;
};
// As the app's `redirectAfterAuth`, to the app's URL; a fresh sign-in reads its new session.
const redirectAfterAuth = async (): Promise<void> => {
  const data = signedIn() ? session : (await authClient.getSession()).data;
  const workspaceID =
    data?.user && "currentWorkspaceID" in data.user && data.user.currentWorkspaceID;

  if (!data?.session) return location.assign(`${APP_URL}/auth/sign-in`);

  location.assign(`${APP_URL}${workspaceID ? `/${workspaceID}/` : "/new-workspace"}`);
};

export { APP_URL, checkSession, redirectAfterAuth, signedIn };
