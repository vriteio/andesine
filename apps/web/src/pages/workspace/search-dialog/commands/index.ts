import type { OnboardingStep } from "@andesine/contracts/entities";
import { useAssistant } from "#web/context/assistant";
import { getHelpMenu } from "../../side-panel/help";
import { type Command, withGroup } from "./command";
import { useAccountCommands } from "./use-account-commands";
import { useCollectionCommands } from "./use-collection-commands";
import { useCreateCommands } from "./use-create-commands";
import { useEntryCommands } from "./use-entry-commands";
import { useNavigationCommands } from "./use-navigation-commands";
import { useSettingsCommands } from "./use-settings-commands";
import { useTrashCommands } from "./use-trash-commands";
import { useWorkspaceCommands } from "./use-workspace-commands";

const STEP_COMMANDS: Partial<Record<OnboardingStep, string>> = {
  new_entry: "new_entry",
  add_collection: "new_collection",
  publish: "publish_entry",
  create_api_key: "create_secret_key",
  invite: "invite_member",
  connect_agent: "connect_an_ai_app"
};

const getHelpCommands = (): Command[] => {
  return getHelpMenu()
    .flatMap(({ items }) => items)
    .map(({ label, icon, href }) => ({
      id: label.toLowerCase().replaceAll(" ", "_"),
      label,
      icon,
      run: () => window.open(href, "_blank", "noreferrer")
    }));
};
/** Goes through the whole workspace: call it only when needed. */
const useCommands = () => {
  const { onboarding } = useAssistant();
  const getCreateCommands = useCreateCommands();
  const getEntryCommands = useEntryCommands();
  const getTrashCommands = useTrashCommands();
  const getCollectionCommands = useCollectionCommands();
  const getNavigationCommands = useNavigationCommands();
  const getWorkspaceCommands = useWorkspaceCommands();
  const getAccountCommands = useAccountCommands();
  const getSettingsCommands = useSettingsCommands();

  return (): Command[] => {
    const nextIDs = (onboarding()?.steps ?? [])
      .filter(({ done }) => !done)
      .map(({ step }) => STEP_COMMANDS[step]);
    const commands = [
      ...getTrashCommands(),
      ...withGroup("Create", getCreateCommands()),
      ...getEntryCommands(),
      ...getCollectionCommands(),
      ...getNavigationCommands(),
      ...getWorkspaceCommands(),
      ...getSettingsCommands(),
      ...getAccountCommands(),
      ...withGroup("Help", getHelpCommands())
    ];
    const nextID = nextIDs.find((nextID) => commands.some(({ id }) => id === nextID));
    const next = commands.find(({ id }) => id === nextID);

    if (!next) return commands;

    return [{ ...next, group: "Next step" }, ...commands.filter((command) => command !== next)];
  };
};

export { useCommands };
export {
  type Command,
  findByName,
  matchesQuery,
  type PaletteOption,
  runAssistantCommand,
  searchCommands,
  toAssistantCommands
} from "./command";
