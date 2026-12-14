import { DotsBackground, IconButton } from "@andesine/components";
import { Title } from "@solidjs/meta";
import { useSearchParams } from "@solidjs/router";
import { ORPCError } from "@orpc/client";
import { createMutation } from "@tanstack/solid-query";
import { type Component, Match, Show, Switch } from "solid-js";
import { client } from "#web/lib/api";

interface MessageProps {
  title: string;
  text: string;
}

const Message: Component<MessageProps> = (props) => (
  <div>
    <h1 class="text-2xl font-semibold">{props.title}</h1>
    <p class="text-sm leading-5 text-base-400">{props.text}</p>
  </div>
);
/** Opened from the email link; a button, so link scanners don't turn emails off. */
const UnsubscribePage: Component = () => {
  const [searchParams] = useSearchParams<{ token?: string }>();
  const unsubscribeMutation = createMutation(() => ({
    mutationFn: (token: string) => client.notifications.unsubscribe({ query: { token } })
  }));
  // Other errors, e.g. network ones, can be tried again.
  const isInvalid = () => {
    const { error } = unsubscribeMutation;

    return !searchParams.token || (error instanceof ORPCError && error.code === "BAD_REQUEST");
  };

  return (
    <main class="relative flex h-full w-full items-center justify-center">
      <Title>Notification emails | Andesine</Title>
      <DotsBackground class="absolute mask-edge-fading-16" />
      <div class="relative min-w-0 p-4 lg:p-24">
        <div class="absolute left-0 top-0 h-full w-full rounded-2xl bg-base-100 mask-edge-fading-4 lg:mask-edge-fading-24" />
        <div class="relative flex w-72 max-w-full flex-col gap-4">
          <Switch>
            <Match when={unsubscribeMutation.isSuccess}>
              <Message
                title="Emails turned off"
                text="You won't get notification emails from this workspace. You can turn them on again in the workspace settings."
              />
            </Match>
            <Match when={isInvalid()}>
              <Message
                title="Couldn't turn off emails"
                text="This link is invalid. Change your notification emails in the workspace settings."
              />
            </Match>
            <Match when={searchParams.token}>
              {(token) => (
                <>
                  <Message
                    title="Notification emails"
                    text="Stop emails about mentions, replies and assignments from this workspace."
                  />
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
                  <Show when={unsubscribeMutation.isError}>
                    <p class="m-0 text-sm leading-5 text-base-400">
                      Couldn't turn off emails. Try again.
                    </p>
                  </Show>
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
