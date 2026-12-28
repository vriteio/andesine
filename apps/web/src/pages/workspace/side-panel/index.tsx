import { useLocation, useNavigate, useParams, useSearchParams } from "@solidjs/router";
import { type Accessor, type Component, Match, Switch } from "solid-js";
import { ExtensionPanelView } from "#web/components/extensions/panel-view";
import { useAssistant } from "#web/context/assistant";
import { useLayout } from "#web/context/layout";
import { getExtensionPanels } from "#web/lib/extensions";

import { ExplorerPanel } from "./explorer";
import { HelpPanel } from "./help";
import { OnboardingChecklist } from "./help/onboarding-checklist";
import { NotificationsPanel } from "./notifications";
import { SettingsMenu } from "./settings-menu";
import { LEFT_SIDE_PANEL_PARAM } from "../panel-navigation";
import { DEFAULT_SIDE_PANEL_WIDTH } from "../side-panel-frame";

interface SidePanelProps {
  selectedPanel?: PrimaryPanel;
  openPanel(panel: PrimaryPanel): void;
  /** Closes the mobile sheet. */
  close?: () => void;
}

/** Extension panels are `ext:<extensionID>:<panelID>`. */
type PrimaryPanel = "explorer" | "notifications" | "help" | "settings" | `ext:${string}`;

const EXTENSION_PANEL_PREFIX = "ext:";

const findLeftExtensionPanel = (panel: string) => {
  return getExtensionPanels("left").find(({ id }) => id === panel);
};

const usePrimaryPanel = (): Accessor<PrimaryPanel> => {
  const location = useLocation();
  const params = useParams<{ workspaceID?: string }>();
  const [searchParams] = useSearchParams();
  const settingsPath = () => `/${params.workspaceID || ""}/settings`;

  return () => {
    const requested = searchParams[LEFT_SIDE_PANEL_PARAM];

    if (requested === "help" || requested === "notifications") return requested;

    if (typeof requested === "string" && findLeftExtensionPanel(requested)) {
      return requested as PrimaryPanel;
    }

    if (
      location.pathname === settingsPath() ||
      location.pathname.startsWith(`${settingsPath()}/`)
    ) {
      return "settings";
    }

    return "explorer";
  };
};

const useOpenPrimaryPanel = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ workspaceID?: string }>();
  const [, setSearchParams] = useSearchParams();
  const { layout, setLayout } = useLayout();
  const currentPanel = usePrimaryPanel();
  const workspacePath = () => `/${params.workspaceID || ""}`;

  return (panel: PrimaryPanel, currentEntryID?: string) => {
    const isSettingsRoute = location.pathname.startsWith(`${workspacePath()}/settings`);

    if (panel === "settings") {
      if (currentPanel() !== "settings") navigate(`${workspacePath()}/settings/personal`);
    } else if (panel === "explorer" && isSettingsRoute) {
      navigate(`${workspacePath()}${currentEntryID ? `/${currentEntryID}` : ""}`);
    } else {
      setSearchParams({ [LEFT_SIDE_PANEL_PARAM]: panel === "explorer" ? undefined : panel });
    }

    if (layout.leftSidePanelWidth === 0) setLayout("leftSidePanelWidth", DEFAULT_SIDE_PANEL_WIDTH);
  };
};

const SidePanel: Component<SidePanelProps> = (props) => {
  const routePanel = usePrimaryPanel();
  const { checklist, restartOnboarding, skipOnboarding } = useAssistant();
  const panel = () => props.selectedPanel || routePanel();
  const helpMenuItems = () => {
    const restart = restartOnboarding();

    if (checklist().length) {
      return [{ label: "Skip onboarding", icon: "i-lucide:skip-forward", onClick: skipOnboarding }];
    }

    return restart
      ? [{ label: "Go through onboarding", icon: "i-lucide:list-checks", onClick: restart }]
      : [];
  };

  return (
    <Switch>
      <Match when={panel() === "settings"}>
        <SettingsMenu />
      </Match>
      <Match when={panel() === "notifications"}>
        <NotificationsPanel onOpen={props.close} />
      </Match>
      <Match when={panel() === "help"}>
        <HelpPanel menuItems={helpMenuItems()}>
          <OnboardingChecklist
            openExplorer={() => props.openPanel("explorer")}
            close={props.close}
          />
        </HelpPanel>
      </Match>
      <Match
        when={panel().startsWith(EXTENSION_PANEL_PREFIX) && findLeftExtensionPanel(panel())}
        keyed
      >
        {(item) => <ExtensionPanelView item={item} context={{}} />}
      </Match>
      <Match when={panel() === "explorer"}>
        <ExplorerPanel />
      </Match>
    </Switch>
  );
};

export { SidePanel, useOpenPrimaryPanel, usePrimaryPanel, findLeftExtensionPanel };
export type { PrimaryPanel };
