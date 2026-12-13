import {
  findDisallowedElementBlock,
  MAX_FRAGMENT_NAME_LENGTH,
  FRAGMENT_BLOCK_TYPES,
  type FragmentBlockType
} from "@andesine/document";
import {
  Combobox,
  DropdownMenu,
  Input,
  TagList,
  Tooltip,
  type MenuItem
} from "@andesine/components";
import type { Editor } from "@tiptap/core";
import clsx from "clsx";
import { createEffect, createSignal, onCleanup, onMount, Show, type JSX } from "solid-js";
import { getResourceNameDetails } from "#editor/extensions/resource-name-tracker";
import { createRequiredMenuItem } from "#editor/ui/views/required-menu-item";

interface FragmentAttrs {
  name: string;
  allowedBlocks: FragmentBlockType[];
  optional?: boolean;
  inherited?: boolean;
  schemaFieldID?: string | null;
  sourceCollectionID?: string | null;
}

interface FragmentMenuProps {
  attrs: FragmentAttrs;
  editor: Editor;
  getPos(): number | undefined;
  schemaMode: boolean;
  /** Entry field from the schema; only its removal is allowed. */
  schemaEnforced: boolean;
  selected: boolean;
  deleteFragment(): void;
  selectFragment(): void;
  updateAttributes(attributes: Partial<FragmentAttrs>): void;
}

const blockTypeDetails: Record<FragmentBlockType, { icon: string; label: string }> = {
  codeBlock: { label: "Code block", icon: "i-lucide:square-code" },
  element: { icon: "i-lucide:code-xml", label: "Element" },
  heading: { icon: "i-lucide:heading", label: "Heading" },
  blockquote: { icon: "i-lucide:text-quote", label: "Blockquote" },
  bulletList: { icon: "i-lucide:list", label: "Bullet list" },
  orderedList: { icon: "i-lucide:list-ordered", label: "Ordered list" },
  taskList: { icon: "i-lucide:list-checks", label: "Task list" },
  horizontalRule: { icon: "i-lucide:minus", label: "Horizontal rule" },
  image: { icon: "i-lucide:image", label: "Image" },
  table: { icon: "i-lucide:table", label: "Table" }
};
const isFragmentBlockType = (value: string): value is FragmentBlockType => {
  return FRAGMENT_BLOCK_TYPES.includes(value as FragmentBlockType);
};

const FragmentMenu = (props: FragmentMenuProps): JSX.Element => {
  const [opened, setOpened] = createSignal(false);
  const [name, setName] = createSignal(props.attrs.name);
  const [nameInputTabIndex, setNameInputTabIndex] = createSignal(0);
  const fragmentNameDetails = () => {
    return getResourceNameDetails(props.editor.state, "fragment", props.getPos(), name());
  };
  const blurInputOnEscape = (event: KeyboardEvent) => {
    const target = event.target;
    const fragmentMenuInput =
      target instanceof HTMLInputElement && target.closest("[data-fragment-menu-input]");
    const comboboxInput = target instanceof Element && target.closest('[data-scope="combobox"]');

    if (event.key !== "Escape" || !fragmentMenuInput || comboboxInput) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    target.blur();
  };
  const commitName = () => props.updateAttributes({ name: name() });
  const allowedBlocks = () => props.attrs.allowedBlocks || [...FRAGMENT_BLOCK_TYPES];
  const hasDisallowedBlocks = (allowed: readonly string[]) => {
    const position = props.getPos();
    const fragment = typeof position === "number" ? props.editor.state.doc.nodeAt(position) : null;

    return Boolean(findDisallowedElementBlock(fragment?.content.toJSON() || [], allowed));
  };
  const availableBlockOptions = () => {
    return FRAGMENT_BLOCK_TYPES.filter((blockType) => !allowedBlocks().includes(blockType)).map(
      (blockType) => ({
        ...blockTypeDetails[blockType],
        value: blockType
      })
    );
  };
  const addAllowedBlock = (value: string) => {
    if (!isFragmentBlockType(value) || allowedBlocks().includes(value)) return;

    props.updateAttributes({
      allowedBlocks: FRAGMENT_BLOCK_TYPES.filter((blockType) => {
        return blockType === value || allowedBlocks().includes(blockType);
      })
    });
  };
  const setAllowedBlocks = (values: string[]) => {
    const blockTypes = values.filter(isFragmentBlockType);

    if (hasDisallowedBlocks(blockTypes)) return;

    props.updateAttributes({
      allowedBlocks: FRAGMENT_BLOCK_TYPES.filter((blockType) => blockTypes.includes(blockType))
    });
  };
  const menuItems = (): Array<Array<MenuItem | (() => JSX.Element)>> => {
    if (props.schemaEnforced) {
      return [
        [
          {
            icon: "i-lucide:trash-2",
            label: "Delete fragment",
            color: "danger",
            onClick: props.deleteFragment
          }
        ]
      ];
    }

    const items: Array<Array<MenuItem | (() => JSX.Element)>> = [
      [
        () => (
          <div class="flex w-full min-w-0 flex-col gap-1 p-1 md:min-w-60" data-fragment-menu-input>
            <Input
              class="w-full min-w-0 bg-base-50"
              label="Fragment name"
              placeholder="Content"
              maxLength={MAX_FRAGMENT_NAME_LENGTH}
              tabIndex={nameInputTabIndex()}
              value={name()}
              setValue={setName}
              slot={() => (
                <Show when={fragmentNameDetails().warning} keyed>
                  {(warning) => (
                    <div class="absolute right-2">
                      <Tooltip
                        content={
                          <span class="max-w-48 whitespace-pre-wrap leading-tight">{warning}</span>
                        }
                      >
                        <div class="i-lucide:triangle-alert h-4 w-4 text-amber-500 leading-tight" />
                      </Tooltip>
                    </div>
                  )}
                </Show>
              )}
              onConfirm={commitName}
              onFocus={() => setNameInputTabIndex(-1)}
              onKeyDown={(event) => event.stopPropagation()}
            />
            <p class="text-xs text-base-400">
              Available via the API as{" "}
              <span class="bg-base-950/2.5 dark:bg-base-950/5 rounded-md py-0.5 px-1">
                <code class="font-mono text-base-500 bg-gradient-to-tr text-transparent bg-clip-text">
                  {fragmentNameDetails().name}
                </code>
              </span>
            </p>
          </div>
        )
      ]
    ];

    if (props.schemaMode) {
      items.push([
        createRequiredMenuItem(!props.attrs.optional, (required) => {
          props.updateAttributes({ optional: !required });
        })
      ]);
      items.push([
        () => (
          <div class="flex w-full min-w-0 flex-col gap-1 p-1 md:max-w-60" data-fragment-menu-input>
            <Combobox
              class="w-full min-w-0"
              closeOnSelect
              label="Allowed blocks"
              options={availableBlockOptions()}
              placeholder="Add block type"
              surfaceClass="!bg-base-50"
              scrollableContainerClass="scrollbar-base"
              setValue={addAllowedBlock}
            />
            <Show when={allowedBlocks().length > 0}>
              <TagList
                values={allowedBlocks()}
                getIcon={(value) => {
                  return isFragmentBlockType(value) ? blockTypeDetails[value].icon : undefined;
                }}
                getLabel={(value) => {
                  return isFragmentBlockType(value) ? blockTypeDetails[value].label : value;
                }}
                isValueDisabled={(value) => {
                  return hasDisallowedBlocks(
                    FRAGMENT_BLOCK_TYPES.filter((blockType) => blockType !== value)
                  );
                }}
                setValues={setAllowedBlocks}
              />
            </Show>
            <p class="text-xs text-base-400">Paragraph is included by default</p>
          </div>
        )
      ]);
    }

    return items;
  };

  createEffect(() => {
    if (!opened()) setName(props.attrs.name);
  });
  onMount(() => {
    document.addEventListener("keydown", blurInputOnEscape, true);
  });
  onCleanup(() => {
    document.removeEventListener("keydown", blurInputOnEscape, true);
  });

  return (
    <DropdownMenu
      title="Fragment settings"
      opened={opened()}
      setOpened={(nextOpened) => {
        if (!opened() && nextOpened) {
          setNameInputTabIndex(0);
          props.selectFragment();
        }

        if (opened() && !nextOpened && !props.schemaEnforced) commitName();

        setOpened(nextOpened);
      }}
      placement="bottom-start"
      portal={false}
      positioningStrategy="absolute"
      cardProps={{ class: "w-full max-w-none not-prose md:max-w-64" }}
      items={menuItems()}
      trigger={() => (
        <button
          type="button"
          class="relative flex mt-1 h-7 md:mt-0 md:h-9 w-full cursor-pointer items-center gap-2 text-sm font-medium"
          aria-label="Configure fragment"
          contentEditable={false}
          data-block-control-anchor
          data-fragment-header
          onClick={props.selectFragment}
        >
          <Show when={props.selected}>
            <span class="absolute inset-y-0 -left-2.5 -z-10 w-[calc(100%+1.25rem)] bg-gradient-to-r from-secondary via-primary to-transparent opacity-10 dark:opacity-20 md:-left-2 md:w-[calc(12rem+0.75rem)] md:rounded-lg" />
          </Show>
          <span class="relative flex h-9 min-w-0 items-center gap-1">
            <span
              data-node-selection-icon
              class={clsx(
                "h-4.5 w-4.5 shrink-0 i-lucide:letter-text",
                props.selected ? "bg-gradient-to-tr" : "text-base-300"
              )}
            />
            <span
              data-node-selection-label
              class={clsx(
                "min-w-0 truncate text-start",
                props.selected ? "bg-gradient-to-tr bg-clip-text text-transparent" : "text-base-500"
              )}
            >
              {props.attrs.name || "Content"}
            </span>
            <Show when={props.schemaMode && !props.attrs.optional}>
              <span
                class="-ml-0.5 mb-1 shrink-0 font-mono text-xs text-red-500"
                aria-label="Required"
              >
                *
              </span>
            </Show>
          </span>
          <span
            data-node-selection-line
            class={clsx(
              "h-px flex-1 rounded-full",
              props.selected
                ? "bg-gradient-to-r from-secondary via-primary to-transparent"
                : "bg-base-200"
            )}
          />
        </button>
      )}
    />
  );
};

export { FragmentMenu };
export type { FragmentAttrs };
