import { Card, Dropdown, Spinner, useShortcuts } from "@andesine/components";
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
  onMount,
  Show,
  Suspense
} from "solid-js";
import { useLayout } from "#web/context/layout";
import { config } from "#web/lib/api";
import { PublishingProvider } from "#web/context/publishing";
import { CommentsProvider } from "./comments/context";
import { listWorkspacesQuery, useWorkspace, WorkspaceProvider } from "#web/context/workspace";
import { GuestAccessPaused } from "#web/components/guest-access-paused";
import { EditorToolbar } from "./editor-toolbar";
import { Menu } from "./menu";
import { ProfileMenu } from "./profile-menu";
import {
  findLeftExtensionPanel,
  type PrimaryPanel,
  SidePanel,
  usePrimaryPanel
} from "./side-panel";
import { VerticalResizeHandle } from "./vertical-resize-handle";
import { SnapshotErrorDialog } from "./snapshot-error-dialog";
import { LandingDraftsDialog } from "./landing-drafts-dialog";
import { SearchDialog } from "./search-dialog";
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
import { LEFT_SIDE_PANEL_PARAM, RIGHT_SIDE_PANEL_PARAM } from "./panel-navigation";

interface WorkspaceRightSidePanelProps {
  hidden: boolean;
}

const DEFAULT_SIDE_PANEL_WIDTH = 248;
const MAX_SIDE_PANEL_WIDTH = 640;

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
        <div
          class="relative flex flex-col items-start justify-center overflow-hidden"
          style={{
            "width": `${layout.rightSidePanelWidth || 0}px`,
            "max-width": `${MAX_SIDE_PANEL_WIDTH}px`
          }}
        >
          <div class="flex h-full w-full flex-col py-2 pl-2 pr-1">
            <Suspense fallback={<div class="h-full w-full" />}>
              <RightSidePanel />
            </Suspense>
          </div>
        </div>
      </aside>
    </Show>
  );
};

const WorkspaceContent: Component<RouteSectionProps> = (props) => {
  const params = useParams<{ slug?: string; workspaceID: string }>();
  const location = useLocation();
  const { layout, setLayout } = useLayout();
  const registerShortcuts = useShortcuts();
  const navigate = useNavigate();
  const notify = useNotify();
  const md = createMediaQuery("(min-width: 768px)");
  const [, setSearchParams] = useSearchParams();
  const panel = usePrimaryPanel();
  const [searchOpened, setSearchOpened] = createSignal(false);
  const [mobilePanel, setMobilePanel] = createSignal<PrimaryPanel>(panel());
  const [mobilePanelOpened, setMobilePanelOpened] = createSignal(false);
  const workspacePath = () => `/${params.workspaceID || ""}`;
  const isSettingsRoute = () => location.pathname.startsWith(`${workspacePath()}/settings`);
  const rightSidePanelHidden = useRightSidePanelHidden();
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

    if (nextPanel === "settings") {
      if (panel() !== "settings") {
        navigate(`${workspacePath()}/settings/personal`);
      }
    } else if (nextPanel === "explorer" && isSettingsRoute()) {
      navigate(`${workspacePath()}${currentEntryID ? `/${currentEntryID}` : ""}`);
    } else {
      setSearchParams({
        [LEFT_SIDE_PANEL_PARAM]:
          nextPanel === "help" || nextPanel.startsWith("ext:") ? nextPanel : undefined
      });
    }

    if (md() && layout.leftSidePanelWidth === 0) {
      setLayout("leftSidePanelWidth", DEFAULT_SIDE_PANEL_WIDTH);
    }
  };
  createEffect(() => {
    const unregisterSearch = registerShortcuts(
      {
        "$mod+k": () => {
          if (!isOffline()) setSearchOpened(true);
          return true;
        }
      },
      { ignore: () => false }
    );
    const unregister = registerShortcuts({
      "$mod+,": () => {
        openPanel("settings");
        return true;
      }
    });

    onCleanup(() => {
      unregisterSearch();
      unregister();
    });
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

  onMount(() => {
    const closeOnNavigation = (event: MouseEvent) => {
      const target = event.target;
      const navigationTarget = target instanceof Element && target.closest("a, [data-entry]");
      const menuTriggerTarget =
        target instanceof Element && target.closest("[data-entry-menu-trigger]");
      const mobilePanelTarget = target instanceof Element && target.closest("[data-mobile-panel]");

      if (navigationTarget && mobilePanelTarget && !menuTriggerTarget) {
        setMobilePanelOpened(false);
      }
    };

    document.addEventListener("click", closeOnNavigation, true);
    onCleanup(() => document.removeEventListener("click", closeOnNavigation, true));
  });

  return (
    <WorkspaceProvider>
      <PublishingProvider>
        <CommentsProvider>
          <WorkspaceAnalytics />
          {/* Tint Safari's top and bottom bars; the bottom one stays below the toolbar's shadow */}
          <div class="pointer-events-none fixed left-0 top-0 z-100 h-1.5 w-full bg-gray-50 md:hidden" />
          <div
            data-safari-bottom-tint
            class="pointer-events-none fixed bottom-0 left-0 z-10 h-1.5 w-full bg-gray-50 md:hidden"
          />
          <div class="flex h-full min-h-0 w-full">
            <aside class="hidden h-full shrink-0 py-3 md:flex">
              <Show when={layout.leftSidePanelWidth === 0}>
                <Menu
                  class="p-3 py-2"
                  activePanel={activePanel()}
                  openSearch={() => setSearchOpened(true)}
                  openPanel={openPanel}
                  direction="vertical"
                />
              </Show>
              <div
                class="relative flex flex-col items-start justify-center overflow-hidden"
                style={{
                  "width": `${layout.leftSidePanelWidth || 0}px`,
                  "max-width": `${MAX_SIDE_PANEL_WIDTH}px`
                }}
              >
                <div class="flex h-full w-full flex-col py-2 pl-2 pr-1">
                  <Menu
                    activePanel={activePanel()}
                    openSearch={() => setSearchOpened(true)}
                    openPanel={openPanel}
                    class="w-full pl-1 pr-2"
                  />
                  <SidePanel />
                  <ProfileMenu class="p-1 pr-2" />
                </div>
              </div>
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
                    <div class="flex w-full flex-1 items-center justify-center text-gray-200">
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
                    openSearch={() => setSearchOpened(true)}
                    openPanel={openPanel}
                    bottomNavigation
                  />
                  <ProfileMenu class="h-full w-full p-0" compact />
                </nav>
              </div>
            </div>
            <WorkspaceRightSidePanel hidden={rightSidePanelHidden()} />
          </div>
          <Dropdown
            title={
              findLeftExtensionPanel(mobilePanel())?.panel.name ??
              { explorer: "Explorer", settings: "Settings", help: "Help" }[
                mobilePanel() as string
              ] ??
              "Help"
            }
            class="md:hidden"
            anchorPoint={{ x: 0, y: 0 }}
            mobileSheetDragFromContent={mobilePanel() !== "explorer"}
            opened={mobilePanelOpened()}
            setOpened={setMobilePanelOpened}
            cardProps={{
              style: { "min-height": mobilePanel() === "explorer" ? "50dvh" : undefined }
            }}
            portal
          >
            <div data-mobile-panel class="flex min-h-0 w-full flex-1 flex-col">
              <SidePanel selectedPanel={mobilePanel()} />
            </div>
          </Dropdown>
          <SearchDialog
            opened={searchOpened() && !isOffline()}
            onClose={() => setSearchOpened(false)}
          />
          <SnapshotErrorDialog />
          <LandingDraftsDialog />
          <Show when={config.PUBLIC_EXTENSIONS_ENABLED}>
            <ExtensionMember />
            <ExtensionLoader />
            <ExtensionNotices />
          </Show>
        </CommentsProvider>
      </PublishingProvider>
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
