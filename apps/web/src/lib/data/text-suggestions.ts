import { revalidate } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { authClient } from "#web/lib/api";

const useTextSuggestionsSetting = () => {
  const notify = useNotify();
  const { currentSession } = useWorkspace();
  const textSuggestionsMutation = createMutation(() => ({
    mutationFn: async (value: boolean) => {
      const { error } = await authClient.updateUser({ textSuggestions: value });

      if (error) throw error;
    },
    onSuccess: () => revalidate("sessions"),
    onError: (error) => {
      console.error(error);
      notify({ type: "error", text: "Failed to change text suggestions" });
    }
  }));
  const textSuggestions = () => {
    return textSuggestionsMutation.isPending
      ? textSuggestionsMutation.variables
      : currentSession()?.user.textSuggestions !== false;
  };

  return { textSuggestions, textSuggestionsMutation };
};

export { useTextSuggestionsSetting };
