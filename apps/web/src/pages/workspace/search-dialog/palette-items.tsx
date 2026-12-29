import type { AssistantConversation } from "@andesine/contracts/entities";
import { Shortcut } from "@andesine/components";
import clsx from "clsx";
import { type Component, For, Match, type ParentProps, Show, Switch } from "solid-js";
import { ScopedIcon } from "#web/components/extensions/scoped-icon";
import type { PaletteOption } from "./commands";

interface PaletteItemsProps {
  items: PaletteOption[];
  firstIndex: number;
  selectedIndex: number;
  setSelectedIndex(index: number): void;
  onSelect(index: number): void;
}

const toConversationOption = ({ id, title, preview }: AssistantConversation): PaletteOption => ({
  id,
  label: title,
  sublabel: preview,
  icon: "i-lucide:message-square-text",
  group: "Conversations"
});
const PaletteLabel: Component<ParentProps> = (props) => (
  <div
    role="presentation"
    class="flex h-7 shrink-0 select-none items-end px-1.25 pb-1 text-xs leading-normal font-medium text-base-400"
  >
    <span class="truncate">{props.children}</span>
  </div>
);
const PaletteItems: Component<PaletteItemsProps> = (props) => (
  <For each={props.items}>
    {(item, index) => {
      const position = () => props.firstIndex + index();
      const startsGroup = () => item.group !== props.items[index() - 1]?.group;

      return (
        <>
          <Show when={item.group && startsGroup()}>
            <PaletteLabel>{item.group}</PaletteLabel>
          </Show>
          <button
            id={`workspace-search-result-${position()}`}
            data-search-result={position()}
            type="button"
            role="option"
            aria-disabled={item.disabled}
            aria-selected={props.selectedIndex === position()}
            class={clsx(
              "flex min-h-7.5 scroll-mt-7 w-full shrink-0 select-none items-start gap-1 rounded-lg py-0.75 pl-0.75 pr-2 text-left font-medium text-row media-mouse:cursor-pointer",
              props.selectedIndex === position() &&
                "md:bg-gradient-to-r md:from-base-500/10 md:to-transparent",
              item.disabled && "text-base-400"
            )}
            onPointerEnter={() => props.setSelectedIndex(position())}
            onClick={() => props.onSelect(position())}
          >
            <div class="flex h-6 w-6 shrink-0 items-center justify-center">
              <Switch fallback={<div class={clsx("h-5 w-5 text-base-400", item.icon)} />}>
                <Match when={item.image}>
                  {(image) => <img src={image()} alt="" class="h-5 w-5 rounded object-contain" />}
                </Match>
                <Match when={item.extension}>
                  {(extension) => (
                    <div class="h-5 w-5 text-base-400">
                      <ScopedIcon extension={extension()} icon={item.icon} />
                    </div>
                  )}
                </Match>
              </Switch>
            </div>
            <div class="flex min-w-0 flex-1 flex-col">
              <span class={clsx("truncate leading-6", item.sublabel && "max-w-7/10")}>
                <Show when={item.path} fallback={item.label}>
                  {(path) => (
                    <For each={path()}>
                      {(name, nameIndex) => (
                        <>
                          <Show when={nameIndex() > 0}>
                            <span class="mx-1 text-base-200">/</span>
                          </Show>
                          {name}
                        </>
                      )}
                    </For>
                  )}
                </Show>
              </span>
              <Show when={item.sublabel}>
                <span class="max-w-4/5 line-clamp-2 text-xs font-normal leading-tight text-base-400">
                  {item.sublabel}
                </span>
              </Show>
            </div>
            <Show when={item.hint}>
              <span class="shrink-0 text-xs font-normal leading-6 text-base-400">{item.hint}</span>
            </Show>
            <Show when={item.shortcut}>
              {(shortcut) => (
                <Shortcut
                  class="hidden h-6 shrink-0 text-[90%] opacity-50 md:flex"
                  shortcut={shortcut()}
                />
              )}
            </Show>
          </button>
        </>
      );
    }}
  </For>
);

export { PaletteItems, PaletteLabel, toConversationOption };
