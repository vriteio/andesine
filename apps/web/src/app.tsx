import { Router, createAsync, query, redirect, revalidate } from "@solidjs/router";
import { MetaProvider, Title } from "@solidjs/meta";
import { MAX_BROWSER_ACCOUNTS } from "@andesine/contracts/limits";
import {
  DropdownProvider,
  IconButton,
  ShortcutsProvider,
  TooltipProvider,
  DotsBackground
} from "@andesine/components";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import { ErrorBoundary, type ParentComponent, Show, Suspense, createSignal } from "solid-js";
import { NotificationsProvider } from "./context/notifications";
import { ClipboardProvider } from "./context/clipboard";
import { ExtensionHostActions } from "./components/extensions/host-actions";
import { Analytics } from "./components/analytics";
import { resetAnalytics } from "./lib/analytics";
import { LayoutProvider } from "./context/layout";
import { GuestAccessPaused } from "./components/guest-access-paused";
import { authClient, client, config } from "./lib/api";
import { getRequestEvent } from "solid-js/web";
import {
  appendRedirectTo,
  needsWelcome,
  normalizeRedirectTo,
  routes,
  toCallbackURL
} from "./lib/navigation";
import { toUserID } from "./lib/primitives";
import { validateWorkspaceID } from "./lib/validation";
import { isOffline, readOfflineState } from "./lib/offline";

// Errors the OAuth server reports when it can't send the person back to the application.
const OAUTH_REQUEST_ERRORS = [
  "client_disabled",
  "invalid_client",
  "invalid_redirect",
  "invalid_request",
  "unauthorized_client",
  "unsupported_prompt_select_account",
  "unsupported_response_type"
];
const rootRedirectQuery = query(async () => {
  const event = getRequestEvent();

  if (!event && typeof window === "undefined") {
    return { success: true };
  }

  const url = new URL(event ? event.request.url : window.location.href);
  const pathname = url.pathname.replace(/\/$/, "");
  const isDeviceRoute = pathname === "/auth/device";
  const isConnectRoute = pathname === "/auth/connect";
  // The OAuth server sends people to sign in with a signed request for the consent page.
  const isOAuthSignIn =
    pathname === "/auth/sign-in" &&
    url.searchParams.has("sig") &&
    url.searchParams.has("client_id");
  const isOAuthRequestError =
    pathname === "/auth/sign-in" &&
    OAUTH_REQUEST_ERRORS.includes(url.searchParams.get("error") || "");
  const consentPath = `/auth/connect${url.search}`;
  const offlineState = readOfflineState();
  const offlinePath = typeof window !== "undefined" ? window.location.pathname : "";

  // The consent page explains requests that aren't valid.
  if (isOAuthRequestError) throw redirect("/auth/connect");

  // The share page signs people in when needed.
  if (pathname.startsWith("/share/")) return { success: true };

  if (isOffline() && offlineState && !isDeviceRoute && !isConnectRoute) {
    if (
      !offlineState.workspaces.some(
        (workspace) =>
          offlinePath.startsWith(`/${workspace.id}/`) || offlinePath === `/${workspace.id}`
      )
    ) {
      throw redirect(`/${offlineState.workspaceID}/`);
    }

    return { success: true };
  }

  const pathSegments = url.pathname.split("/").filter(Boolean);
  const workspaceID = pathSegments[0] || "";
  // Starts with the session check to save a round trip.
  const workspacesRequest = validateWorkspaceID(workspaceID) ? client.workspaces.list() : null;

  // Signed-out users are redirected before the request is awaited.
  workspacesRequest?.catch(() => {});

  const { data, error } = await authClient.getSession();

  if (error && isOffline() && offlineState) return { success: true };
  const isAuthRoute = url.pathname.startsWith("/auth");
  const isInviteRoute = url.pathname === "/invite";
  const isWelcomeRoute = pathname === "/auth/welcome";
  const isNewWorkspaceRoute = url.pathname === "/new-workspace";
  const isAddAccount = url.searchParams.get("addAccount") === "true";
  const redirectTo = normalizeRedirectTo(url.searchParams.get("redirectTo"));

  if (!data?.session) {
    // A failed check isn't a signed-out user, so the identity stays.
    if (!error) resetAnalytics();

    if (isOAuthSignIn) throw redirect(appendRedirectTo("/auth/sign-in", consentPath));

    if (!isAuthRoute || isConnectRoute || isWelcomeRoute) {
      throw redirect(appendRedirectTo("/auth/sign-in", `${url.pathname}${url.search}`));
    }

    return { success: true };
  } else {
    const { currentWorkspaceID } = data.user;

    if (isOAuthSignIn) throw redirect(consentPath);

    // The browser can't read these cookies, so they're only checked in SSR.
    const cookies = event?.request.headers.get("cookie") ?? "";
    const deviceCookie = `_multi-${data.session.token.toLowerCase()}=`;
    const hasDeviceCookie = !event || cookies.includes(deviceCookie);
    const isAccountPage = pathname === "/auth/sign-in" || pathname === "/auth/sign-up";
    // The device and consent pages change accounts by signing in again.
    const isAccountChange = redirectTo?.startsWith("/auth/");
    const isAccountLimitReached =
      isAccountPage &&
      !isAccountChange &&
      hasDeviceCookie &&
      cookies.split("_multi-").length > MAX_BROWSER_ACCOUNTS;
    const canAddAccount = isAuthRoute && isAddAccount && !isAccountLimitReached;

    if (isDeviceRoute || isConnectRoute || canAddAccount) {
      return { success: true };
    }

    if (isInviteRoute) {
      return { success: true };
    }

    if (isWelcomeRoute) {
      const welcomeWorkspaceID = url.searchParams.get("workspaceID") || currentWorkspaceID || "";
      const workspaces = await client.workspaces.list();
      const welcomeWorkspace = workspaces.find(({ id }) => id === welcomeWorkspaceID);

      if (needsWelcome(welcomeWorkspace)) return { success: true };

      throw redirect(`/${welcomeWorkspace?.id ?? currentWorkspaceID ?? ""}`);
    }

    if (redirectTo) {
      throw redirect(redirectTo);
    }

    if (isNewWorkspaceRoute) {
      return { success: true };
    }

    if (workspacesRequest) {
      // Without this cookie the account isn't listed, so its content can't load.
      if (!hasDeviceCookie) {
        const path = `${url.pathname}${url.search}`;
        const isCookieRestored = event?.response.headers
          .getSetCookie()
          .some((cookie) => cookie.includes(deviceCookie));

        // A renewal restores it; the URL is absolute, as the router skips paths to the same page.
        throw redirect(
          isCookieRestored ? toCallbackURL(path) : appendRedirectTo("/auth/sign-in", path, true)
        );
      }

      const workspaces = await workspacesRequest;
      // The list covers all signed-in accounts, but requests use only the active one.
      const activeWorkspaces = workspaces.filter(({ userID }) => userID === toUserID(data.user.id));
      const workspace = activeWorkspaces.find(({ id }) => id === workspaceID);

      if (!workspace) {
        throw redirect(activeWorkspaces[0] ? `/${activeWorkspaces[0].id}` : "/new-workspace");
      }

      if (pathSegments.length === 1) {
        if (needsWelcome(workspace)) throw redirect(`/auth/welcome?workspaceID=${workspaceID}`);

        if (workspace.currentEntryID) {
          throw redirect(`/${workspaceID}/${workspace.currentEntryID}`);
        }
      }

      return { success: true };
    }

    if (!currentWorkspaceID) {
      throw redirect(`/new-workspace`);
    }

    if (currentWorkspaceID) {
      throw redirect(`/${currentWorkspaceID}`);
    }
  }

  return { success: true };
}, "root-redirect");

interface ErrorDetails {
  code?: unknown;
  data?: unknown;
}
interface GuestAccessPauseData {
  workspaceID?: unknown;
  accessRequested?: unknown;
}
interface AppErrorProps {
  reset(): void;
}

/** A paused guest's error, checked by shape as SSR errors aren't ORPCError instances. */
const getGuestAccessPause = (error: unknown) => {
  const details = error && typeof error === "object" ? (error as ErrorDetails) : null;
  const data = details?.data as GuestAccessPauseData | undefined;
  const workspaceID = typeof data?.workspaceID === "string" ? data.workspaceID : null;

  if (details?.code !== "GUEST_ACCESS_PAUSED" || !workspaceID) return null;

  return { workspaceID, accessRequested: data?.accessRequested === true };
};
const AppError = (props: AppErrorProps) => {
  const [retrying, setRetrying] = createSignal(false);
  const retry = async () => {
    setRetrying(true);

    try {
      await revalidate();
      props.reset();
    } catch {
      setRetrying(false);
    }
  };

  return (
    <main class="relative flex h-full w-full items-center justify-center">
      <Title>Something went wrong | Andesine</Title>
      <DotsBackground class="absolute hidden md:block mask-edge-fading-16" />
      <div class="relative p-4 lg:p-24">
        <div class="absolute left-0 top-0 h-full w-full rounded-2xl bg-base-50 md:bg-base-100 md:mask-edge-fading-4 lg:mask-edge-fading-24" />
        <div class="relative flex w-72 flex-col gap-4">
          <div>
            <h1 class="text-2xl font-semibold">Something went wrong</h1>
            <p class="text-sm leading-5 text-base-400">
              The page couldn’t be loaded. Check your connection and try again.
            </p>
          </div>
          <IconButton
            icon="i-lucide:rotate-cw"
            class="w-full gap-1"
            iconProps={{ class: "h-5 w-5 text-base-400" }}
            text="base"
            size="medium"
            label="Retry"
            onClick={retry}
            disabled={retrying()}
          />
        </div>
      </div>
    </main>
  );
};
const RootLayout: ParentComponent = (props) => {
  const queryClient = new QueryClient();

  createAsync(() => rootRedirectQuery(), { deferStream: true });

  return (
    <MetaProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <DropdownProvider>
            <ShortcutsProvider>
              <NotificationsProvider>
                <ClipboardProvider>
                  <Show when={config.PUBLIC_EXTENSIONS_ENABLED}>
                    <ExtensionHostActions />
                  </Show>
                  <Analytics />
                  <LayoutProvider>
                    <ErrorBoundary
                      fallback={(error, reset) => {
                        const paused = getGuestAccessPause(error);

                        if (paused) return <GuestAccessPaused {...paused} />;

                        console.error("Failed to render the app", error);
                        return <AppError reset={reset} />;
                      }}
                    >
                      {/* No fallback here to avoid showing loading state while the root redirect query is being resolved */}
                      <Suspense>{props.children}</Suspense>
                    </ErrorBoundary>
                  </LayoutProvider>
                </ClipboardProvider>
              </NotificationsProvider>
            </ShortcutsProvider>
          </DropdownProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </MetaProvider>
  );
};

interface AppProps {
  url?: string;
}

const App = (props: AppProps) => (
  <Router url={props.url} root={RootLayout}>
    {routes}
  </Router>
);

export default App;
