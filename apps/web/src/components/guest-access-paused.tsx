import { IconButton } from "@andesine/components";
import clsx from "clsx";
import { Title } from "@solidjs/meta";
import { createAsync, revalidate } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { type Component, Show } from "solid-js";
import { AuthFrame } from "#web/components/auth-frame";
import { listWorkspacesQuery } from "#web/context/workspace";
import { client } from "#web/lib/api";

interface GuestAccessPausedProps {
  workspaceID: string;
  accessRequested: boolean;
}

/** For a deactivated guest; their other workspaces stay open. */
const GuestAccessPaused: Component<GuestAccessPausedProps> = (props) => {
  const workspaces = createAsync(() => listWorkspacesQuery());
  const requestMutation = createMutation(() => ({
    mutationFn: () => client.memberships.requestAccess({ workspaceID: props.workspaceID }),
    // A guest reactivated meanwhile gets the workspace back.
    onSuccess: () => revalidate(listWorkspacesQuery.key)
  }));
  const switchMutation = createMutation(() => ({
    mutationFn: (workspaceID: string) => client.workspaces.switch({ workspaceID }),
    onSuccess: (_, workspaceID) => window.location.assign(`/${workspaceID}/`)
  }));
  const workspaceName = () => {
    return workspaces()?.find(({ id }) => id === props.workspaceID)?.name || "this workspace";
  };
  // Of the same account, as switching uses its session.
  const otherWorkspace = () => {
    const userID = workspaces()?.find(({ id }) => id === props.workspaceID)?.userID;

    return workspaces()?.find((workspace) => {
      return (
        workspace.id !== props.workspaceID && !workspace.accessPaused && workspace.userID === userID
      );
    });
  };
  const requested = () => props.accessRequested || requestMutation.isSuccess;

  return (
    <AuthFrame>
      <Title>Access paused | Andesine</Title>
      <div class="flex flex-col gap-4">
        <div>
          <span class="text-2xl font-semibold">Your access to {workspaceName()} is paused</span>
          <div class="text-gray-400 leading-5 text-sm">
            <Show
              when={requested()}
              fallback="Your guest access was paused. Request access to have it restored."
            >
              Request sent. Workspace managers will be notified.
            </Show>
          </div>
        </div>
        <IconButton
          icon="i-lucide:send"
          class="w-full gap-1"
          iconProps={{ class: clsx("h-5 w-5", requested() && "text-gray-300") }}
          variant={requested() ? "secondary" : "primary"}
          text="base"
          size="medium"
          label={requested() ? "Request sent" : "Request access"}
          loading={requestMutation.isPending}
          disabled={requested()}
          onClick={() => requestMutation.mutate()}
        />
        <Show when={requestMutation.isError}>
          <div class="text-sm text-red-500">Failed to send the request. Try again later.</div>
        </Show>
        <Show when={switchMutation.isError}>
          <div class="text-sm text-red-500">Failed to open the workspace. Try again later.</div>
        </Show>
        <div class="flex flex-col items-start justify-center w-full text-sm text-gray-400">
          <span>Not right now?</span>
          <IconButton
            icon="i-lucide:arrow-right"
            iconProps={{ class: "h-4 w-4" }}
            variant="link"
            link={otherWorkspace() ? undefined : "/new-workspace"}
            label={() => (
              <span>
                {otherWorkspace() ? `Go to ${otherWorkspace()!.name}` : "Create new workspace"}
              </span>
            )}
            class="flex-row-reverse gap-1 inline-flex font-medium px-0 -mt-1"
            loading={switchMutation.isPending}
            onClick={() => {
              const workspace = otherWorkspace();

              if (workspace) switchMutation.mutate(workspace.id);
            }}
          />
        </div>
      </div>
    </AuthFrame>
  );
};

export { GuestAccessPaused };
