import type { Theme } from "@andesine/contracts/entities";
import { revalidate } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { authClient } from "#web/lib/api";
import { applyTheme } from "#web/lib/theme";

const THEME_OPTIONS = [
  { value: "auto", label: "System", icon: "i-lucide:monitor" },
  { value: "light", label: "Light", icon: "i-lucide:sun" },
  { value: "dark", label: "Dark", icon: "i-lucide:moon" }
];

const useThemeSetting = () => {
  const notify = useNotify();
  const { currentSession } = useWorkspace();
  const theme = () => currentSession()?.user.theme ?? "auto";
  const themeMutation = createMutation(() => ({
    mutationFn: async (value: Theme) => {
      applyTheme(value);

      const { error } = await authClient.updateUser({ theme: value });

      if (error) throw error;
    },
    onSuccess: () => revalidate("sessions"),
    onError: (error) => {
      console.error(error);
      applyTheme(theme());
      notify({ type: "error", text: "Failed to change the theme" });
    }
  }));

  return { theme, themeMutation };
};

export { THEME_OPTIONS, useThemeSetting };
