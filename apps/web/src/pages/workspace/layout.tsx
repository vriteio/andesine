import { Card, Spinner, useShortcuts } from "@andesine/components";
import {
  createAsync,
  type RouteSectionProps,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams
} from "@solidjs/router";
import {
  type Component,
  createEffect,
  createSignal,
  on,
  onCleanup,
  Show,
  Suspense
} from "solid-js";
import { useLayout } from "#web/context/layout";
import { config } from "#web/lib/api";
import { AssistantProvider } from "#web/context/assistant";
import { PaletteProvider } from "#web/context/palette";
import { AccessProvider } from "#web/context/access";
import { PublishingProvider } from "#web/context/publishing";
import { CommentsProvider } from "./comments/context";
import { listWorkspacesQuery, useWorkspace, WorkspaceProvider } from "#web/context/workspace";
import { GuestAccessPaused } from "#web/components/guest-access-paused";
import { EditorToolbar } from "./editor-toolbar";
import { Menu } from "./menu";
import { notificationsQuery } from "#web/lib/data";
import { ProfileMenu } from "./profile-menu";
import {
  findLeftExtensionPanel,
  type PrimaryPanel,
  SidePanel,
  useOpenPrimaryPanel,
  usePrimaryPanel
} from "./side-panel";
import { REVEAL_PARAM } from "./panel-navigation";
import { VerticalResizeHandle } from "./vertical-resize-handle";
import { revealedItem, setRevealedItem } from "./side-panel/explorer/explorer-view";
import { SidePanelFrame } from "./side-panel-frame";
import { MobilePanelSheet } from "./mobile-panel-sheet";
import { SnapshotErrorDialog } from "./snapshot-error-dialog";
import { LandingDraftsDialog } from "./landing-drafts-dialog";
import { SearchDialog } from "./search-dialog";
import { MoveActionsProvider } from "./side-panel/explorer/move-actions";
import { PublishingActionsProvider } from "./side-panel/explorer/publishing-actions";
import { SchemaActionsProvider } from "./side-panel/explorer/schema-actions";
import { WorkspaceAnalytics } from "#web/components/analytics";
import { ExtensionLoader } from "#web/components/extensions/extension-loader";
import { ExtensionMember } from "#web/components/extensions/extension-member";
import { ExtensionNotices } from "#web/components/extensions/extension-notices";
import { isOffline } from "#web/lib/offline";
import { registerWebMCPTools } from "#web/lib/webmcp";
import { createMediaQuery } from "@solid-primitives/media";
import { useNotify } from "#web/context/notifications";
import {
  RightSidePanel,
  useRightSidePanelHidden,
  useRightSidePanelLoading,
  useRightSidePanelOptions
} from "./right-side-panel";
import clsx from "clsx";
import { RIGHT_SIDE_PANEL_PARAM } from "./panel-navigation";

interface WorkspaceRightSidePanelProps {
  hidden: boolean;
}

const WorkspaceRightSidePanel: Component<WorkspaceRightSidePanelProps> = (props) => {
  const params = useParams<{ slug?: string }>();
  const [searchParams] = useSearchParams();
  const { layout, setLayout } = useLayout();
  const { content } = useWorkspace();
  const options = useRightSidePanelOptions();
  const loading = useRightSidePanelLoading();
  const isDocumentRoute = () => {
    return Boolean(params.slug?.startsWith("ent_") || params.slug?.startsWith("sch_"));
  };
  // An open panel stays while its panels load: a requested extension's, or the document's
  // until content shows whether it exists.
  const available = () => {
    const isLoadingRequested = loading() && Boolean(searchParams[RIGHT_SIDE_PANEL_PARAM]);
    const isLoadingDocument = isDocumentRoute() && (content.loading() || content.accessLoading());
    const isKeptOpen = layout.rightSidePanelWidth > 0 && (isLoadingDocument || isLoadingRequested);

    return !props.hidden && (options().length > 0 || isKeptOpen);
  };

  return (
    <Show when={available()} fallback={<div class="hidden w-3 md:block" />}>
      <aside
        class={clsx(
          "hidden h-full shrink-0 py-3 md:flex",
          layout.rightSidePanelWidth === 0 && "pr-3"
        )}
      >
        <VerticalResizeHandle
          side="right"
          width={layout.rightSidePanelWidth}
          resize={(size) => setLayout("rightSidePanelWidth", size)}
        />
        <SidePanelFrame width={`${layout.rightSidePanelWidth || 0}px`}>
          <Suspense fallback={<div class="h-full w-full" />}>
            <RightSidePanel />
          </Suspense>
        </SidePanelFrame>
      </aside>
    </Show>
  );
};

const WorkspaceContent: Component<RouteSectionProps> = (props) => {
  const params = useParams<{ slug?: string; workspaceID: string }>();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams<{ [REVEAL_PARAM]?: string }>();
  const { layout, setLayout } = useLayout();
  const registerShortcuts = useShortcuts();
  const navigate = useNavigate();
  const notify = useNotify();
  const md = createMediaQuery("(min-width: 768px)");
  const panel = usePrimaryPanel();
  const openPrimaryPanel = useOpenPrimaryPanel();
  const [mobilePanel, setMobilePanel] = createSignal<PrimaryPanel>(panel());
  const [mobilePanelOpened, setMobilePanelOpened] = createSignal(false);
  const workspacePath = () => `/${params.workspaceID || ""}`;
  const rightSidePanelHidden = useRightSidePanelHidden();
  const notifications = createAsync(async () => (isOffline() ? null : notificationsQuery(true)), {
    initialValue: null
  });
  const activePanel = () => (md() || !mobilePanelOpened() ? panel() : mobilePanel());
  const openPanel = (nextPanel: PrimaryPanel, currentEntryID?: string) => {
    if (nextPanel === "settings") {
      if (isOffline()) {
        notify({ type: "error", text: "Settings are unavailable while offline" });

        return;
      }
    }

    if (!md()) {
      setMobilePanel(nextPanel);
      setMobilePanelOpened(true);

      return;
    }

    openPrimaryPanel(nextPanel, currentEntryID);
  };
  createEffect(
    on(
      () => searchParams[REVEAL_PARAM],
      (id, previousID) => {
        // First out of the URL, as opening the explorer changes the URL too.
        if (id) setSearchParams({ [REVEAL_PARAM]: undefined }, { replace: true });
        else if (previousID) setRevealedItem({ id: previousID });
      }
    )
  );
  createEffect(
    on(revealedItem, (target) => {
      if (target) openPanel("explorer", target.entryID);
    })
  );
  createEffect(() => {
    const unregister = registerShortcuts({
      "$mod+,": () => {
        openPanel("settings");
        return true;
      }
    });

    onCleanup(unregister);
  });

  createEffect(() => {
    const controller = new AbortController();

    registerWebMCPTools({
      workspaceID: params.workspaceID,
      openEntryID: () => (params.slug?.startsWith("ent_") ? params.slug : undefined),
      openEntry: (entryID) => navigate(`${workspacePath()}/${entryID}`),
      signal: controller.signal
    });
    onCleanup(() => controller.abort());
  });

  createEffect(() => {
    if (md()) {
      setMobilePanelOpened(false);
    }
  });

  createEffect(
    on(
      () => location.pathname,
      () => setMobilePanelOpened(false),
      { defer: true }
    )
  );

  return (
    <WorkspaceProvider>
      <AccessProvider>
        <PublishingProvider>
          <PaletteProvider>
            <AssistantProvider>
              <CommentsProvider>
                <PublishingActionsProvider>
                  <SchemaActionsProvider>
                    <MoveActionsProvider>
                      <WorkspaceAnalytics />
                      {/* Tint Safari's bars; the bottom one stays below the toolbar's shadow */}
                      <div class="pointer-events-none fixed left-0 top-0 z-100 h-1.5 w-full bg-base-50 md:hidden" />
                      <div
                        data-safari-bottom-tint
                        class="pointer-events-none fixed bottom-0 left-0 z-10 h-1.5 w-full bg-base-50 md:hidden"
                      />
                      <div class="flex h-full min-h-0 w-full">
                        <aside class="hidden h-full shrink-0 py-3 md:flex">
                          <Show when={layout.leftSidePanelWidth === 0}>
                            <Menu
                              class="p-3 py-2"
                              activePanel={activePanel()}
                              openPanel={openPanel}
                              direction="vertical"
                            />
                          </Show>
                          <SidePanelFrame width={`${layout.leftSidePanelWidth || 0}px`}>
                            <Menu
                              activePanel={activePanel()}
                              openPanel={openPanel}
                              class="w-full pl-1 pr-2"
                            />
                            <SidePanel openPanel={openPanel} />
                            <ProfileMenu class="p-1 pr-2" />
                          </SidePanelFrame>
                          <VerticalResizeHandle
                            width={layout.leftSidePanelWidth}
                            resize={(size) => setLayout("leftSidePanelWidth", size)}
                          />
                        </aside>
                        <div class="flex h-full min-h-0 min-w-0 flex-1 flex-col md:py-3">
                          <Card
                            class="z-1 @container/editor relative flex min-h-0 w-full flex-1 flex-col items-center justify-center overflow-hidden p-0 max-md:!border-0 max-md:!rounded-none max-md:!shadow-none"
                            shade
                          >
                            <EditorToolbar />
                            <Suspense
                              fallback={
                                <div class="flex w-full flex-1 items-center justify-center text-base-200">
                                  <Spinner />
                                </div>
                              }
                            >
                              {props.children}
                            </Suspense>
                          </Card>
                          <div class="relative z-20 shrink-0 ml-[var(--mobile-floating-left)] mr-[var(--mobile-floating-right)] mb-[var(--mobile-floating-bottom)] md:hidden">
                            <div data-mobile-sheet-anchor="surface" class="absolute inset-0" />
                            <nav
                              data-mobile-sheet-anchor="content"
                              class="min-h-12 relative grid grid-flow-col auto-cols-fr items-center overflow-hidden rounded-2xl"
                              aria-label="Workspace navigation"
                            >
                              <Menu
                                activePanel={activePanel()}
                                openPanel={openPanel}
                                bottomNavigation
                              />
                              <ProfileMenu
                                class="h-full w-full p-0"
                                compact
                                notifications={{
                                  count: notifications.latest?.unreadCount,
                                  open: () => openPanel("notifications")
                                }}
                              />
                            </nav>
                          </div>
                        </div>
                        <WorkspaceRightSidePanel hidden={rightSidePanelHidden()} />
                      </div>
                      <MobilePanelSheet
                        title={
                          findLeftExtensionPanel(mobilePanel())?.panel.name ??
                          {
                            explorer: "Explorer",
                            settings: "Settings",
                            help: "Help",
                            notifications: "Notifications"
                          }[mobilePanel() as string] ??
                          "Help"
                        }
                        explorer={mobilePanel() === "explorer"}
                        opened={mobilePanelOpened()}
                        setOpened={setMobilePanelOpened}
                      >
                        <SidePanel
                          selectedPanel={mobilePanel()}
                          openPanel={openPanel}
                          close={() => setMobilePanelOpened(false)}
                        />
                      </MobilePanelSheet>
                      <SearchDialog />
                      <SnapshotErrorDialog />
                      <LandingDraftsDialog />
                      <Show when={config.PUBLIC_EXTENSIONS_ENABLED}>
                        <ExtensionMember />
                        <ExtensionLoader />
                        <ExtensionNotices />
                      </Show>
                    </MoveActionsProvider>
                  </SchemaActionsProvider>
                </PublishingActionsProvider>
              </CommentsProvider>
            </AssistantProvider>
          </PaletteProvider>
        </PublishingProvider>
      </AccessProvider>
    </WorkspaceProvider>
  );
};
/** A paused guest gets the paused page, without loading the workspace's data. */
const WorkspaceLayout: Component<RouteSectionProps> = (props) => {
  const params = useParams<{ workspaceID: string }>();
  const workspaces = createAsync(() => listWorkspacesQuery());
  const pausedWorkspace = () => {
    return workspaces()?.find(({ id, accessPaused }) => id === params.workspaceID && accessPaused);
  };

  return (
    <Show when={workspaces()}>
      <Show when={pausedWorkspace()} fallback={<WorkspaceContent {...props} />}>
        {(workspace) => (
          <GuestAccessPaused
            workspaceID={workspace().id}
            accessRequested={workspace().accessRequested}
          />
        )}
      </Show>
    </Show>
  );
};

export default WorkspaceLayout;
