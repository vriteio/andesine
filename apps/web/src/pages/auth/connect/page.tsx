import { Button, Checkbox, Combobox, IconButton, TagList, Tooltip } from "@andesine/components";
import { Title } from "@solidjs/meta";
import { createAsync, query, useLocation, useSearchParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { createMemo, createSignal, Match, Show, Switch, type Component } from "solid-js";
import { IdentityCard } from "#web/components/identity-card";
import { WorkspacesIcon } from "#web/components/workspaces-icon";
import { useNotify } from "#web/context/notifications";
import { authClient, client } from "#web/lib/api";
import { appendRedirectTo } from "#web/lib/navigation";
import { toUserID } from "#web/lib/primitives";

interface PublicClient {
  client_id: string;
  client_name?: string;
}
interface ConsentResult {
  url?: string;
}
interface MCPResource {
  /** Set for a workspace's MCP URL; the fixed URL lets the person pick workspaces. */
  workspaceID?: string;
}

const WRITE_SCOPE = "andesine:write";
const ALL_WORKSPACES = "all";

const consentSessionQuery = query(async () => {
  const result = await authClient.getSession();

  if (result.error) throw new Error("Could not load your account");

  return result.data;
}, "consent-session");
const consentClientQuery = query(async (clientID: string) => {
  const { data } = await authClient.$fetch<PublicClient>("/oauth2/public-client", {
    query: { client_id: clientID }
  });

  return data ?? null;
}, "consent-client");
const consentWorkspacesQuery = query(() => client.workspaces.list(), "consent-workspaces");
const readParam = (value: string | string[] | undefined): string => {
  return (Array.isArray(value) ? value[0] : value) ?? "";
};
// The API URL can have a path prefix, so only the end of the path is matched.
const parseMCPResource = (resource: string): MCPResource | null => {
  try {
    const match = /\/mcp(?:\/([^/]+))?$/.exec(new URL(resource).pathname);

    return match ? { workspaceID: match[1] } : null;
  } catch {
    return null;
  }
};

/** Consent for an OAuth client, such as an MCP connector, to access workspaces. */
const ConnectPage: Component = () => {
  const notify = useNotify();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const clientID = () => readParam(searchParams.client_id);
  const scopes = () => readParam(searchParams.scope).split(" ").filter(Boolean);
  const [allowChanges, setAllowChanges] = createSignal(true);
  const [pickedWorkspaces, setPickedWorkspaces] = createSignal<string[]>();
  const session = createAsync(() => consentSessionQuery(), { deferStream: true });
  const oauthClient = createAsync(() => consentClientQuery(clientID()), { deferStream: true });
  const workspaces = createAsync(() => consentWorkspacesQuery(), { deferStream: true });
  const consentMutation = createMutation(() => ({
    mutationFn: async (accept: boolean) => {
      const requestedScopes = scopes().filter(
        (scope) => accept && (allowChanges() || scope !== WRITE_SCOPE)
      );
      const { data, error } = await authClient.$fetch<ConsentResult>("/oauth2/consent", {
        method: "POST",
        body: {
          accept,
          ...(accept && { scope: requestedScopes.join(" "), workspaces: grant() }),
          oauth_query: window.location.search.slice(1)
        }
      });

      if (error || !data?.url) throw new Error(error?.message || "Could not complete the request");

      return data.url;
    },
    retry: false
  }));
  const resource = () => parseMCPResource(readParam(searchParams.resource));
  const availableWorkspaces = () => {
    const user = session()?.user;
    const workspaceID = resource()?.workspaceID;

    // The list covers all signed-in accounts, but the app gets access as the active one.
    return workspaces()?.filter(({ id, userID, guest }) => {
      const usable = user && userID === toUserID(user.id) && !guest;

      return usable && (!workspaceID || id === workspaceID);
    });
  };
  const onlyWorkspace = () => {
    return availableWorkspaces()?.length === 1 ? availableWorkspaces()![0] : undefined;
  };
  const workspaceOptions = createMemo(() => [
    { label: "All workspaces", value: ALL_WORKSPACES, icon: WorkspacesIcon },
    ...(availableWorkspaces() ?? []).map(({ id, name, logo }) => ({
      label: name,
      value: id,
      icon: logo
        ? () => <img src={logo} alt="" class="h-full w-full rounded object-contain" />
        : "i-lucide:hexagon"
    }))
  ]);
  const selectedWorkspaces = () => {
    return pickedWorkspaces() ?? (availableWorkspaces() ?? []).slice(0, 1).map(({ id }) => id);
  };
  const unselectedOptions = createMemo(() => {
    return workspaceOptions().filter(({ value }) => !selectedWorkspaces().includes(value));
  });
  const allWorkspaces = () => selectedWorkspaces().includes(ALL_WORKSPACES);
  const grant = () => selectedWorkspaces().join(",");
  const clientName = () => oauthClient()?.client_name || "An application";
  const accountLabel = () => {
    const user = session()?.user;

    return user?.name ? `${user.name} (${user.email})` : user?.email;
  };
  const requestsChanges = () => scopes().includes(WRITE_SCOPE);
  const canChange = () => requestsChanges() && allowChanges();
  const accessNote = () => {
    if (!allWorkspaces() && selectedWorkspaces().length < 2) return;

    const access = allWorkspaces()
      ? "all workspaces, also ones you join later"
      : "all of these workspaces";
    const changes = canChange()
      ? " It should ask you in the chat before it changes one of them."
      : "";

    return `${clientName()} can read ${access}.${changes}`;
  };
  const validRequest = () => Boolean(clientID() && resource() && searchParams.sig);
  const busy = () => consentMutation.isPending;
  const returnPath = () => `/auth/connect${location.search}`;
  const signInLink = () => appendRedirectTo("/auth/sign-in", returnPath(), true);

  const getWorkspaceOption = (value: string) => {
    return workspaceOptions().find((option) => option.value === value);
  };
  const addWorkspace = (value: string) => {
    const replaces = value === ALL_WORKSPACES || allWorkspaces();

    setPickedWorkspaces(replaces ? [value] : [...selectedWorkspaces(), value]);
  };
  const respond = async (accept: boolean) => {
    if (busy()) return;

    try {
      window.location.assign(await consentMutation.mutateAsync(accept));
    } catch (error) {
      notify({
        type: "error",
        text: "Request not completed",
        description:
          error instanceof Error
            ? `${error.message}. Start the connection again from the application.`
            : "Start the connection again from the application."
      });
    }
  };

  return (
    <div class="flex flex-col">
      <Title>Connect {clientName()} | Andesine</Title>
      <Switch>
        <Match when={!validRequest() || oauthClient() === null}>
          <h1 class="text-2xl font-semibold">Request not valid</h1>
          <p class="text-sm leading-5 text-base-400">
            Start the connection again from the application.
          </p>
        </Match>
        <Match when={availableWorkspaces()?.length === 0}>
          <h1 class="text-2xl font-semibold">Workspace not available</h1>
          <div class="text-sm leading-5 text-base-400 break-words">
            <Show
              when={resource()?.workspaceID}
              fallback="This account has no workspace to connect:"
            >
              <span class="font-medium text-base-900">{clientName()}</span> wants to access a
              workspace that this account can't use:
            </Show>
            <IdentityCard
              image={session()?.user.image}
              imageAlt="Your avatar"
              title={session()?.user.name || session()?.user.email || ""}
              description={session()?.user.name ? session()?.user.email : undefined}
            />
          </div>
          <Button link={signInLink()} size="medium" class="w-full mt-3 text-center">
            Change account
          </Button>
          <Show when={resource()?.workspaceID}>
            <p class="text-sm leading-5 text-base-400 mt-4">
              Is this the right account? Then check the server URL in the application.
            </p>
          </Show>
        </Match>
        <Match when={availableWorkspaces()}>
          <h1 class="text-2xl font-semibold">Connect {clientName()}</h1>
          <div class="flex flex-col border-b border-base-200 pb-3 text-base-400 leading-5 text-sm">
            <Show
              when={onlyWorkspace()}
              fallback={
                <>
                  <span class="break-words">
                    {clientName()} wants to access workspaces of{" "}
                    <span class="font-medium text-base-900">{accountLabel()}</span>:{" "}
                    <Show when={accessNote()}>
                      {(note) => (
                        <Tooltip
                          content={
                            <span class="max-w-56 whitespace-pre-wrap leading-tight">{note()}</span>
                          }
                          wrapperClass="inline-flex align-top"
                          fixed
                        >
                          <IconButton
                            icon="i-lucide:info"
                            iconProps={{ class: "h-4 w-4" }}
                            variant="ghost"
                            class="p-0.5"
                            aria-label={note()}
                          />
                        </Tooltip>
                      )}
                    </Show>
                  </span>
                  <Combobox
                    class="mt-2"
                    options={unselectedOptions()}
                    placeholder="Add workspace"
                    emptyLabel="No workspaces found"
                    scrollableContainerClass="max-h-48"
                    disabled={busy()}
                    setValue={addWorkspace}
                  />
                  <Show when={selectedWorkspaces().length}>
                    <TagList
                      class="-mx-2 -mb-2.5 mt-1 max-h-36 w-auto overflow-y-auto px-2 pb-2.5 pt-1 scrollbar-sm"
                      values={selectedWorkspaces()}
                      disabled={busy()}
                      getLabel={(value) => getWorkspaceOption(value)?.label ?? value}
                      getIcon={(value) => getWorkspaceOption(value)?.icon}
                      setValues={setPickedWorkspaces}
                    />
                  </Show>
                </>
              }
            >
              {(target) => (
                <>
                  {clientName()} wants to access the workspace:
                  <IdentityCard
                    image={target().logo}
                    imageAlt={`${target().name} logo`}
                    title={target().name}
                    description={accountLabel()}
                  />
                </>
              )}
            </Show>
          </div>
          <Show when={requestsChanges()}>
            <label class="flex items-start gap-2 mt-3 cursor-pointer text-sm leading-5 text-base-400">
              <Checkbox
                size="small"
                checked={allowChanges()}
                setChecked={setAllowChanges}
                disabled={busy()}
              />
              <span>
                <span class="font-medium text-base-600">Enable write access:</span> create, edit,
                move, publish, share, and delete content.
              </span>
            </label>
          </Show>
          <div class="flex items-center gap-2 mt-3.5">
            <Tooltip content="Deny access">
              <IconButton
                aria-label="Deny access"
                icon="i-lucide:x"
                size="medium"
                disabled={busy()}
                loading={busy() && consentMutation.variables === false}
                onClick={() => respond(false)}
              />
            </Tooltip>
            <Button
              class="flex-1"
              size="medium"
              disabled={busy() || !grant()}
              loading={busy() && consentMutation.variables === true}
              onClick={() => respond(true)}
            >
              Approve
            </Button>
          </div>
          <div class="flex flex-col items-start text-sm text-base-400 mt-4">
            <span>Want to use another account?</span>
            <div class="inline-flex -mt-1">
              <IconButton
                icon="i-lucide:arrow-right-left"
                iconProps={{ class: "w-3.5 h-3.5" }}
                variant="link"
                label={() => <span>Change account</span>}
                disabled={busy()}
                link={signInLink()}
                class="flex-row-reverse gap-1 inline-flex font-medium px-0"
              />
            </div>
          </div>
        </Match>
      </Switch>
    </div>
  );
};

export default ConnectPage;
