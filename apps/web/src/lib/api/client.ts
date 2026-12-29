import type { APIContract } from "@andesine/contracts/api";
import { createORPCClient, onError, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { createAuthClient } from "better-auth/solid";
import {
  emailOTPClient,
  inferAdditionalFields,
  multiSessionClient
} from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { config } from "./config";
import { getRequestEvent } from "solid-js/web";
import { validateWorkspaceID } from "#web/lib/validation";
import { lockOfflineState, setOffline } from "#web/lib/offline";

const fetchWithConnectivity: typeof fetch = async (input, init) => {
  const response = await fetch(input, init).catch((error: unknown) => {
    if (typeof window !== "undefined" && !navigator.onLine) setOffline(true);
    throw error;
  });

  if (typeof window !== "undefined") setOffline(false);
  return response;
};

// Requests after this long without input don't count as a guest's activity.
const IDLE_AFTER_MS = 5 * 60 * 1000;

// Page-close requests use keepalive, so they finish after the page closes.
let isPageClosing = false;
let lastInputAt = Date.now();

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => (isPageClosing = true));
  window.addEventListener("pageshow", () => (isPageClosing = false));

  for (const type of ["pointerdown", "keydown", "wheel", "touchstart"]) {
    window.addEventListener(type, () => (lastInputAt = Date.now()), {
      capture: true,
      passive: true
    });
  }
}

const getRouteWorkspaceID = () => {
  if (typeof window !== "undefined") {
    const routeSegment = window.location.pathname.split("/").filter(Boolean)[0] || "";

    return validateWorkspaceID(routeSegment) ? routeSegment : "";
  }

  const event = getRequestEvent();
  const pathname = event ? new URL(event.request.url).pathname : "";
  const routeSegment = pathname.split("/").filter(Boolean)[0] || "";

  return validateWorkspaceID(routeSegment) ? routeSegment : "";
};
const link = new RPCLink({
  url: `${config.PUBLIC_API_URL}/rpc`,
  clientInterceptors: [
    onError((error) => {
      if (error instanceof ORPCError) {
        if (error.code === "UNAUTHORIZED") {
          if (typeof window !== "undefined") {
            lockOfflineState();

            if (!window.location.pathname.startsWith("/auth/")) {
              window.location.assign(
                `/auth/sign-in?redirectTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`
              );
            }
          }

          throw error;
        }
      }
    })
  ],
  fetch: (request, init, options) => {
    const event = getRequestEvent();
    const requestHeaders = Object.fromEntries(event?.request.headers.entries() || []);
    const headers: Record<string, string> = {
      ...Object.fromEntries(request.headers.entries()),
      ...(requestHeaders.cookie ? { cookie: requestHeaders.cookie } : {})
    };
    const workspaceID = getRouteWorkspaceID();

    if (workspaceID) {
      headers["x-workspace-id"] = workspaceID;
    }

    if (options.context.headers) {
      Object.assign(headers, options.context.headers);
    }

    const idle = typeof window !== "undefined" && Date.now() - lastInputAt > IDLE_AFTER_MS;

    if (idle) headers["x-background-request"] = "1";

    const send = (input: Request, keepalive: boolean) => {
      return fetchWithConnectivity(input, { ...init, credentials: "include", headers, keepalive });
    };
    // A copy, as the first try reads the body.
    const retry = isPageClosing ? request.clone() : null;

    // Keep-alive bodies over 64 KB fail at once; resend them without keep-alive.
    return send(request, isPageClosing).catch((error: unknown) => {
      if (!retry || !(error instanceof TypeError)) throw error;

      return send(retry, false);
    });
  }
});
const client: ContractRouterClient<APIContract> = createORPCClient(link);
const authClient = createAuthClient({
  baseURL: config.PUBLIC_API_URL,
  basePath: "/auth",
  fetchOptions: {
    async customFetchImpl(input, init) {
      const event = getRequestEvent();
      const requestHeaders = Object.fromEntries(event?.request.headers.entries() || []);
      const initHeaders = Object.fromEntries(new Headers(init?.headers).entries());
      const headers: Record<string, string> = {
        ...initHeaders,
        "cookie": requestHeaders["cookie"] || "",
        "content-type":
          initHeaders["content-type"] || requestHeaders["content-type"] || "application/json"
      };

      const workspaceID = getRouteWorkspaceID();

      if (workspaceID) {
        headers["x-workspace-id"] = workspaceID;
      }

      const response = await fetchWithConnectivity(input, {
        ...init,
        credentials: "include",
        headers
      });

      // Passes a session renewed during SSR on to the browser.
      for (const cookie of event ? response.headers.getSetCookie() : []) {
        event?.response.headers.append("set-cookie", cookie);
      }

      return response;
    }
  },
  plugins: [
    emailOTPClient(),
    passkeyClient(),
    multiSessionClient(),
    inferAdditionalFields({
      user: {
        currentWorkspaceID: { type: "string", required: false },
        theme: { type: ["auto", "light", "dark"], required: false },
        textSuggestions: { type: "boolean", required: false }
      }
    })
  ]
});

export { client, authClient };

export type {
  Collection,
  Entry,
  Group,
  Invite,
  Key,
  KeyKind,
  KeyPermission,
  Membership,
  Permission,
  Role,
  UserProfile
} from "@andesine/contracts/entities";
export type {
  CollectionAccess,
  CollectionAction,
  EntryAction
} from "@andesine/contracts/permissions";
export type { WorkspaceEvent } from "@andesine/contracts/events";
