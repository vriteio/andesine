import type { NotificationEmail, Theme } from "@andesine/contracts/entities";
import { createMediaQuery } from "@solid-primitives/media";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { EMAIL_OPTIONS, useNotificationEmailMutation } from "#web/lib/data";
import { useTextSuggestionsSetting } from "#web/lib/data/text-suggestions";
import { THEME_OPTIONS, useThemeSetting } from "#web/lib/data/theme";
import { type Command, onlyIf, toPaletteOptions, withGroup } from "./command";
import { useOpenPage } from "./use-open-page";

const SWITCH_OPTIONS = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" }
];

const useSettingsCommands = () => {
  const openPage = useOpenPage();
  const palette = usePalette();
  const md = createMediaQuery("(min-width: 768px)");
  const { currentWorkspace, hasPermission } = useWorkspace();
  const { theme, themeMutation } = useThemeSetting();
  const { textSuggestions, textSuggestionsMutation } = useTextSuggestionsSetting();
  const emailMutation = useNotificationEmailMutation();
  const getAPICommands = (): Command[] => {
    if (!currentWorkspace() || currentWorkspace()!.guest) return [];

    return [
      ...onlyIf(
        hasPermission("api_keys"),
        {
          id: "create_publishable_key",
          label: "Create publishable key",
          keywords: "api",
          icon: "i-tabler:circle-key",
          run: () => openPage("settings/key?kind=publishable")
        },
        {
          id: "create_secret_key",
          label: "Create secret key",
          keywords: "api",
          icon: "i-lucide:key-round",
          run: () => openPage("settings/key?kind=secret")
        }
      ),
      ...onlyIf(hasPermission("webhooks"), {
        id: "create_webhook",
        label: "Create webhook",
        keywords: "api",
        icon: "i-lucide:webhook",
        run: () => openPage("settings/webhook")
      })
    ];
  };
  const getPreferenceCommands = (): Command[] => {
    const autocomplete = palette.available() && textSuggestions() ? "on" : "off";

    return [
      {
        id: "change_theme",
        label: "Theme",
        keywords: "appearance color mode",
        icon: "i-lucide:sun-moon",
        description: "Changes the color theme of the app",
        searchable: true,
        input: {
          placeholder: "Choose a theme",
          options: () => toPaletteOptions(THEME_OPTIONS, "i-lucide:sun-moon", theme())
        },
        run: (input) => themeMutation.mutateAsync(input as Theme)
      },
      ...onlyIf(palette.available() && md(), {
        id: "change_text_suggestions",
        label: "Text suggestions",
        keywords: "autocomplete",
        icon: "i-lucide:text-cursor-input",
        hint: autocomplete === "on" ? "On" : "Off",
        description: "Turns the suggestions while the member writes on or off",
        searchable: true,
        input: {
          placeholder: "Suggest text while you write",
          options: () => {
            return toPaletteOptions(SWITCH_OPTIONS, "i-lucide:text-cursor-input", autocomplete);
          }
        },
        run: (input) => textSuggestionsMutation.mutateAsync(input === "on")
      }),
      {
        id: "change_email_notifications",
        label: "Email notifications",
        icon: "i-lucide:mail",
        description:
          "Changes when the member gets notifications by email: all (right away), daily or off",
        hidden: true,
        input: {
          placeholder: "Choose when to get emails",
          options: () => toPaletteOptions(EMAIL_OPTIONS, "i-lucide:mail")
        },
        run: (input) => emailMutation.mutateAsync(input as NotificationEmail)
      }
    ];
  };

  return (): Command[] => [
    ...withGroup("API", getAPICommands()),
    ...withGroup("Preferences", getPreferenceCommands())
  ];
};

export { useSettingsCommands };
