import { createMediaQuery } from "@solid-primitives/media";
import { useNavigate, useSearchParams } from "@solidjs/router";
import { useLayout } from "#web/context/layout";
import { useWorkspace } from "#web/context/workspace";
import { config } from "#web/lib/api";
import { getExtensionPanels } from "#web/lib/extensions";
import { COMMENTS_PANEL_ID, useComments } from "../../comments/context";
import { RIGHT_SIDE_PANEL_PARAM } from "../../panel-navigation";
import {
  DEFAULT_RIGHT_SIDE_PANEL_WIDTH,
  getPanelParam,
  useRightSidePanelHidden,
  useRightSidePanelOptions
} from "../../right-side-panel";
import { type PrimaryPanel, useOpenPrimaryPanel } from "../../side-panel";
import { DEFAULT_SIDE_PANEL_WIDTH } from "../../side-panel-frame";
import { type Command, getExtensionPageCommands, onlyIf, withGroup } from "./command";
import { useOpenPage } from "./use-open-page";

interface SettingsPage {
  path: string;
  label: string;
  keywords?: string;
  icon: string;
  visible: boolean;
}

const LEFT_PANELS = [
  { id: "explorer", label: "Explorer", icon: "i-lucide:files" },
  { id: "notifications", label: "Notifications", icon: "i-lucide:inbox" },
  { id: "help", label: "Help", icon: "i-lucide:help-circle" }
];

const useNavigationCommands = () => {
  const [, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const openPage = useOpenPage();
  const openPrimaryPanel = useOpenPrimaryPanel();
  const md = createMediaQuery("(min-width: 768px)");
  const comments = useComments();
  const rightPanels = useRightSidePanelOptions();
  const rightPanelHidden = useRightSidePanelHidden();
  const { layout, setLayout } = useLayout();
  const { currentEntryID, currentWorkspace, hasPermission, workspaceID } = useWorkspace();
  const isMember = () => Boolean(currentWorkspace() && !currentWorkspace()!.guest);
  const isPro = () => currentWorkspace()?.subscriptionPlan === "pro";
  const getRightPanelCommands = (): Command[] => {
    if (rightPanelHidden()) return [];

    return rightPanels()
      .filter(({ id }) => md() || id === COMMENTS_PANEL_ID)
      .map((option) => ({
        id: `open_${option.id}`,
        label: option.label,
        icon: option.icon,
        extension: option.extension,
        description: option.extension ? undefined : `Shows the ${option.label} side panel`,
        run: () => {
          if (!md()) {
            comments.setSheetOpened(true);

            return;
          }

          setSearchParams({ [RIGHT_SIDE_PANEL_PARAM]: getPanelParam(option) });
          if (layout.rightSidePanelWidth === 0) {
            setLayout("rightSidePanelWidth", DEFAULT_RIGHT_SIDE_PANEL_WIDTH);
          }
        }
      }));
  };
  const getLeftPanelCommands = (): Command[] => {
    const extensionPanels = getExtensionPanels("left").map(({ id, panel, extension }) => ({
      id,
      label: panel.name,
      icon: panel.icon,
      extension: extension.name
    }));

    if (!md()) return [];

    return [
      ...LEFT_PANELS.map((panel) => ({
        ...panel,
        description: `Shows the ${panel.label} side panel`
      })),
      ...extensionPanels
    ].map((panel) => ({
      ...panel,
      id: `open_${panel.id}`,
      run: () => openPrimaryPanel(panel.id as PrimaryPanel, currentEntryID())
    }));
  };
  const getPanelToggles = (): Command[] => {
    const leftOpened = layout.leftSidePanelWidth > 0;
    const rightOpened = layout.rightSidePanelWidth > 0;

    if (!md()) return [];

    return [
      {
        id: "toggle_left_panel",
        label: leftOpened ? "Close left side panel" : "Open left side panel",
        keywords: "toggle sidebar show hide",
        icon: leftOpened ? "i-lucide:panel-left-close" : "i-lucide:panel-left-open",
        description: "Opens or closes the left side panel",
        run: () => setLayout("leftSidePanelWidth", leftOpened ? 0 : DEFAULT_SIDE_PANEL_WIDTH)
      },
      ...onlyIf(!rightPanelHidden() && rightPanels().length, {
        id: "toggle_right_panel",
        label: rightOpened ? "Close right side panel" : "Open right side panel",
        keywords: "toggle sidebar show hide",
        icon: rightOpened ? "i-lucide:panel-right-close" : "i-lucide:panel-right-open",
        description: "Opens or closes the right side panel",
        run: () => {
          setLayout("rightSidePanelWidth", rightOpened ? 0 : DEFAULT_RIGHT_SIDE_PANEL_WIDTH);
        }
      })
    ];
  };
  const getPages = (): SettingsPage[] => {
    const member = isMember();
    const personalKeywords =
      "profile full name image add passkeys security connected apps theme suggestions delete account";
    const canReadAPI = hasPermission("read:api_keys") || hasPermission("read:webhooks");
    const canReadSharing = hasPermission("sharing") || hasPermission("workspace");
    const canReadBilling =
      hasPermission("read:billing") && Boolean(currentWorkspace()?.billingEnabled);

    return [
      {
        path: "personal",
        label: "Personal",
        keywords: member ? personalKeywords : `${personalKeywords} email notifications`,
        icon: "i-lucide:circle-user",
        visible: true
      },
      {
        path: "workspace",
        label: "General",
        keywords: "workspace name logo assistant ande ai email notifications delete",
        icon: "i-lucide:hexagon",
        visible: member
      },
      {
        path: "extensions",
        label: "Extensions",
        icon: "i-tabler:puzzle",
        visible: member && Boolean(config.PUBLIC_EXTENSIONS_ENABLED)
      },
      {
        path: "api",
        label: "API",
        keywords: "publishable secret keys webhooks",
        icon: "i-tabler:terminal-2",
        visible: member && canReadAPI
      },
      {
        path: "billing",
        label: "Billing",
        keywords: "subscription plan usage credits spending limit",
        icon: "i-lucide:credit-card",
        visible: member && canReadBilling
      },
      {
        path: "publishing",
        label: "Publishing",
        keywords: "create channels sites",
        icon: "i-lucide:radio",
        visible: member
      },
      {
        path: "sharing",
        label: "Sharing",
        keywords: "links email maximum expiry policy visitors",
        icon: "i-tabler:world-share",
        visible: member && canReadSharing
      },
      {
        path: "members",
        label: "Members",
        keywords: "invite people",
        icon: "i-lucide:users",
        visible: member
      },
      {
        path: "guests",
        label: "Guests",
        keywords: "invite people auto-deactivation returning",
        icon: "i-tabler:users-share",
        visible: member && isPro()
      },
      {
        path: "groups",
        label: "Groups",
        keywords: "create people",
        icon: "i-tabler:users-group",
        visible: member
      },
      {
        path: "roles",
        label: "Roles",
        keywords: "create permissions",
        icon: "i-lucide:shield",
        visible: member
      }
    ].filter(({ visible }) => visible);
  };

  return (): Command[] => {
    return withGroup("Navigation", [
      ...getRightPanelCommands(),
      ...getLeftPanelCommands(),
      ...getPanelToggles(),
      ...getExtensionPageCommands({
        context: "workspace",
        workspaceID: workspaceID(),
        open: navigate
      }),
      {
        id: "open_settings",
        label: "Settings",
        keywords: "preferences",
        icon: "i-lucide:settings-2",
        shortcut: "$mod+,",
        description: "Opens a page of the settings",
        searchable: true,
        input: {
          placeholder: "Choose a page",
          options: () => getPages().map(({ path, ...page }) => ({ id: path, ...page }))
        },
        run: (input) => openPage(`settings/${input}`)
      }
    ]);
  };
};

export { useNavigationCommands };
