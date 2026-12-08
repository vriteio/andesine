import { type Component, onMount, Show, Suspense } from "solid-js";
import { type RouteSectionProps, useLocation } from "@solidjs/router";
import { Skeleton } from "@andesine/components";
import { AuthFrame } from "#web/components/auth-frame";
import { lockOfflineState } from "#web/lib/offline";

const AuthLayout: Component<RouteSectionProps> = (props) => {
  const location = useLocation();
  const pathname = () => location.pathname.replace(/\/$/, "");
  // Signed-in OAuth pages keep the session, so they keep the offline state and render complete.
  const isOAuthRoute = () => ["/auth/device", "/auth/connect"].includes(pathname());

  onMount(() => {
    if (
      !isOAuthRoute() &&
      new URLSearchParams(window.location.search).get("addAccount") !== "true"
    ) {
      lockOfflineState();
    }
  });

  return (
    <AuthFrame>
      <Suspense
        fallback={
          <Show when={!isOAuthRoute()}>
            <div class="flex flex-col w-full">
              <Skeleton
                class={["my-1 h-6 w-2/5", "h-8 my-1 w-3/5", "my-4 h-8 w-full", "mt-1 h-8 w-2/5"]}
              />
            </div>
          </Show>
        }
      >
        {props.children}
      </Suspense>
    </AuthFrame>
  );
};

export default AuthLayout;
