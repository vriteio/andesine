import { DotsBackground, IconButton } from "@andesine/components";
import { Title } from "@solidjs/meta";
import { useSearchParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, Match, Switch } from "solid-js";
import { client } from "#web/lib/api";

/** Opened from the email link; a button, so link scanners don't turn emails off. */
const UnsubscribePage: Component = () => {
  const [searchParams] = useSearchParams<{ token?: string }>();
  const unsubscribeMutation = createMutation(() => ({
    mutationFn: (token: string) => client.notifications.unsubscribe({ query: { token } })
  }));

  return (
    <main class="relative flex h-full w-full items-center justify-center">
      <Title>Notification emails | Andesine</Title>
      <DotsBackground class="absolute mask-edge-fading-16" />
      <div class="relative min-w-0 p-4 lg:p-24">
        <div class="absolute left-0 top-0 h-full w-full rounded-2xl bg-base-100 mask-edge-fading-4 lg:mask-edge-fading-24" />
        <div class="relative flex w-72 max-w-full flex-col gap-4">
          <Switch>
            <Match when={unsubscribeMutation.isSuccess}>
              <div>
                <h1 class="text-2xl font-semibold">Emails turned off</h1>
                <p class="text-sm leading-5 text-base-400">
                  You won't get notification emails from this workspace. You can turn them on again
                  in your personal settings.
                </p>
              </div>
            </Match>
            <Match when={unsubscribeMutation.isError || !searchParams.token}>
              <div>
                <h1 class="text-2xl font-semibold">Couldn't turn off emails</h1>
                <p class="text-sm leading-5 text-base-400">
                  This link is invalid. Change your notification emails in your personal settings.
                </p>
              </div>
            </Match>
            <Match when={searchParams.token}>
              {(token) => (
                <>
                  <div>
                    <h1 class="text-2xl font-semibold">Notification emails</h1>
                    <p class="text-sm leading-5 text-base-400">
                      Stop emails about mentions, replies and assignments from this workspace.
                    </p>
                  </div>
                  <IconButton
                    icon="i-lucide:bell-off"
                    class="w-full gap-1"
                    iconProps={{ class: "h-5 w-5 text-base-400" }}
                    text="base"
                    size="medium"
                    label="Turn off emails"
                    loading={unsubscribeMutation.isPending}
                    onClick={() => unsubscribeMutation.mutate(token())}
                  />
                </>
              )}
            </Match>
          </Switch>
        </div>
      </div>
    </main>
  );
};

export default UnsubscribePage;
