import { createAsync, query, revalidate, useNavigate } from "@solidjs/router";
import { Title } from "@solidjs/meta";
import { type Component, createSignal, Show } from "solid-js";
import { IconButton, Input, Tooltip } from "@andesine/components";
import { AuthFrame } from "#web/components/auth-frame";
import { authClient, client } from "#web/lib/api";
import { getPostAuthRedirectPath } from "#web/lib/navigation";
import { createMutation } from "@tanstack/solid-query";
import { resetAnalytics } from "#web/lib/analytics";

const workspacesQuery = query(() => client.workspaces.list(), "workspaces");

const NewWorkspacePage: Component = () => {
  const navigate = useNavigate();
  const workspaces = createAsync(() => workspacesQuery());
  const [name, setName] = createSignal("");
  const [error, setError] = createSignal("");
  const createWorkspaceMutation = createMutation(() => ({
    mutationFn: (input: { name: string }) => {
      return client.workspaces.create(input);
    }
  }));
  const signOutMutation = createMutation(() => ({
    mutationFn: async () => {
      const { error } = await authClient.signOut();

      if (!error) resetAnalytics();

      return true;
    }
  }));
  const handleCreate = async () => {
    if (createWorkspaceMutation.isPending) return;

    const trimmedName = name().trim();

    if (!trimmedName) {
      setError("Workspace name is required");

      return;
    }

    setError("");

    try {
      const workspace = await createWorkspaceMutation.mutateAsync({ name: trimmedName });

      await revalidate("workspaces");
      navigate(`/auth/welcome?workspaceID=${workspace.id}`, { replace: true });
    } catch {
      setError("Failed to create workspace");
    }
  };
  const goBack = async () => {
    const fallbackWorkspaceID = workspaces()?.[0]?.id;
    const redirectPath = await getPostAuthRedirectPath();

    navigate(
      redirectPath === "/new-workspace" && fallbackWorkspaceID
        ? `/${fallbackWorkspaceID}/`
        : redirectPath
    );
  };

  return (
    <AuthFrame>
      <Title>Create a workspace | Andesine</Title>
      <div>
        <span class="text-2xl font-semibold">New workspace</span>
        <div class="text-base-400 leading-5 text-sm">
          Give your workspace a name to get started.
        </div>
      </div>
      <div class="flex flex-col my-4 gap-2.5">
        <Input
          size="medium"
          color="base"
          variant="solid"
          placeholder="Workspace name"
          value={name()}
          setValue={setName}
          onEnter={handleCreate}
          labelWrapperClass="flex"
          slotWrapperClass="gap-1.5"
          slot={() => (
            <Tooltip content="Continue">
              <IconButton
                disabled={!name().trim() || createWorkspaceMutation.isPending}
                loading={createWorkspaceMutation.isPending}
                icon="i-lucide:arrow-right"
                variant="primary"
                size="medium"
                onClick={handleCreate}
              />
            </Tooltip>
          )}
        />
        {error() && <div class="text-red-500 text-sm">{error()}</div>}
      </div>
      <div class="flex flex-col items-start justify-center w-full transform text-sm text-base-400">
        <Show
          when={(workspaces() || []).length > 0}
          fallback={
            <>
              <span>Not right now?</span>
              <IconButton
                icon="i-lucide:log-out"
                iconProps={{ class: "h-4 w-4" }}
                variant="link"
                label={() => <span>Log out</span>}
                class="gap-1 inline-flex font-medium px-0 -mt-1"
                loading={signOutMutation.isPending}
                onClick={async () => {
                  await signOutMutation.mutateAsync();
                  window.location.href = "/auth/sign-in";
                }}
              ></IconButton>
            </>
          }
        >
          <span>Already have a workspace?</span>
          <IconButton
            icon="i-lucide:arrow-left"
            iconProps={{ class: "h-4 w-4" }}
            variant="link"
            label={() => <span>Go back</span>}
            class="gap-1 inline-flex font-medium px-0 -mt-1"
            onClick={goBack}
          ></IconButton>
        </Show>
      </div>
    </AuthFrame>
  );
};

export default NewWorkspacePage;
