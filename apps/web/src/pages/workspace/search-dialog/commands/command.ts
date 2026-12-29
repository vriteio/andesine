import type { AssistantCommand } from "@andesine/contracts/entities";
import {
  getAvailablePagePath,
  getExtensionPages,
  type PageContextIDs,
  resolvePageContext
} from "#web/lib/extensions";

interface PaletteOption {
  id: string;
  label: string;
  path?: string[];
  keywords?: string;
  sublabel?: string;
  icon: string;
  image?: string | null;
  extension?: string;
  hint?: string;
  shortcut?: string;
  disabled?: boolean;
  group?: string;
}
interface CommandInput {
  placeholder: string;
  value?: string;
  maxLength?: number;
  optional?: boolean;
  options?(): PaletteOption[];
}
interface Command extends PaletteOption {
  input?: CommandInput;
  searchable?: boolean;
  description?: string;
  hidden?: boolean;
  run(input: string): unknown;
}
interface SettingOption {
  value: string;
  label: string;
  icon?: string;
}
interface ExtensionPageCommandsInput {
  context: "workspace" | "collection" | "entry";
  workspaceID: string;
  ids?: PageContextIDs;
  open(path: string): void;
}

/** The contract's limit. */
const MAX_INPUT_LENGTH = 300;

const matchesQuery = (
  { label, keywords = "" }: Pick<PaletteOption, "label" | "keywords">,
  query: string
): boolean => {
  const text = `${label} ${keywords}`.toLowerCase();
  // Also the parts of a word, e.g. of "user-guides".
  const words = [...text.split(" "), ...text.split(/[^\p{L}\p{N}]+/u)];

  return query
    .toLowerCase()
    .split(/\s+/)
    .every((term) => words.some((word) => word.startsWith(term)));
};
/** Names that start with the query come first. */
const findByName = <Item extends { name: string }>(
  items: Item[],
  query: string,
  limit: number
): Item[] => {
  const startsWithQuery = ({ name }: Item) => name.toLowerCase().startsWith(query.toLowerCase());

  return items
    .filter(({ name }) => matchesQuery({ label: name }, query))
    .sort((a, b) => Number(startsWithQuery(b)) - Number(startsWithQuery(a)))
    .slice(0, limit);
};
const searchCommands = (commands: Command[], query: string): Command[] => {
  return commands.flatMap((command) => {
    if (matchesQuery(command, query)) return [command];
    if (!command.searchable) return [];

    return (command.input?.options?.() ?? [])
      .filter(({ label, keywords = "" }) => {
        const words = `${command.label} ${command.keywords ?? ""} ${keywords}`;

        return matchesQuery({ label, keywords: words }, query);
      })
      .map(({ id, label, icon, image }) => ({
        id: command.id,
        label,
        icon,
        image,
        hint: command.label,
        group: command.group,
        run: () => command.run(id)
      }));
  });
};
const withGroup = (group: string, commands: Command[]): Command[] => {
  return commands.map((command) => ({ ...command, group }));
};
const onlyIf = (condition: unknown, ...commands: Command[]) => (condition ? commands : []);
const confirmWith = (placeholder: string, icon: string): CommandInput => ({
  placeholder,
  options: () => [{ id: "confirm", label: "Confirm", icon }]
});
const toPaletteOptions = (
  options: SettingOption[],
  icon: string,
  current?: string
): PaletteOption[] => {
  return options.map((option) => ({
    id: option.value,
    label: option.label,
    icon: option.icon ?? icon,
    hint: option.value === current ? "Current" : undefined
  }));
};
const getExtensionPageCommands = (input: ExtensionPageCommandsInput): Command[] => {
  const ids = input.ids ? resolvePageContext(input.ids) : {};

  return getExtensionPages(input.context).flatMap(({ extension, page }) => {
    const path = getAvailablePagePath(input.workspaceID, extension.extensionID, page, ids);

    return onlyIf(path, {
      id: `page:${extension.extensionID}:${page.id}`,
      label: page.name,
      icon: page.icon,
      extension: extension.name,
      hint: extension.displayName,
      run: () => input.open(path!)
    });
  });
};
const toAssistantCommands = (commands: Command[]): AssistantCommand[] => {
  return commands.flatMap(({ id, description, input }) => {
    if (!description) return [];

    const values = input?.options?.().map((option) => option.id);
    const list = values && `One of ${values.join(", ")}`;
    const isListed = list && list.length <= MAX_INPUT_LENGTH;

    return [{ id, description, input: isListed ? list : input?.placeholder }];
  });
};
const runAssistantCommand = async (
  commands: Command[],
  id: string,
  input = ""
): Promise<string> => {
  const command = commands.find((item) => item.id === id && item.description);
  const options = command?.input?.options?.();

  if (!command) return "This command isn't available now.";
  if (options && !options.some((option) => option.id === input)) return "The input isn't valid.";

  try {
    await command.run(input);

    return "Done.";
  } catch (error) {
    console.error(error);

    return "The command failed.";
  }
};

export {
  confirmWith,
  findByName,
  getExtensionPageCommands,
  matchesQuery,
  onlyIf,
  runAssistantCommand,
  searchCommands,
  toAssistantCommands,
  toPaletteOptions,
  withGroup
};
export type { Command, PaletteOption };
