import { createListCollection, Select as ArkSelect } from "@ark-ui/solid/select";
import clsx from "clsx";
import { createMemo, For, type JSX, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { Button } from "./button";
import { Card } from "./card";
import { PresencePortal } from "./presence-portal";

interface Option {
  icon?: string | (() => JSX.Element);
  label: string;
  value: string;
}

interface OptionIconProps {
  icon: string | (() => JSX.Element);
  selected?: boolean;
}
interface SelectProps<O extends Option> {
  disabled?: boolean;
  opened?: boolean;
  options: O[];
  portal?: boolean;
  positioningStrategy?: "absolute" | "fixed";
  value?: string;
  placeholder?: string;
  title?: string;
  class?: string;
  triggerClass?: string;
  setOpened?(opened: boolean): void;
  setValue?(value: string): void;
}

const OptionIcon = (props: OptionIconProps): JSX.Element => {
  const isMask = () => typeof props.icon === "string";

  return (
    <span
      class={clsx(
        "h-4.5 w-4.5 shrink-0",
        isMask() && props.icon,
        // Only icon masks take the gradient; an image, e.g. a person's, keeps its own colors.
        isMask() &&
          (props.selected
            ? "bg-gradient-to-tr media-mouse:group-data-[highlighted]/select-item:bg-none media-mouse:group-data-[highlighted]/select-item:bg-white"
            : "text-base-400")
      )}
    >
      {typeof props.icon === "function" && <Dynamic component={props.icon} />}
    </span>
  );
};
const Select = <O extends Option>(props: SelectProps<O>): JSX.Element => {
  const collection = createMemo(() => createListCollection({ items: props.options }));
  const selectedIcon = () => props.options.find(({ value }) => value === props.value)?.icon;

  return (
    <ArkSelect.Root
      class={clsx(props.portal === false && "relative", props.class)}
      collection={collection()}
      disabled={props.disabled}
      loopFocus
      open={props.opened}
      positioning={{
        placement: "bottom-end",
        offset: { mainAxis: 4 },
        strategy: props.positioningStrategy
      }}
      value={props.value ? [props.value] : []}
      onOpenChange={(details) => props.setOpened?.(details.open)}
      onValueChange={(details) => props.setValue?.(details.value[0] || "")}
      lazyMount
      unmountOnExit
    >
      <ArkSelect.Control>
        <ArkSelect.Trigger
          asChild={(triggerProps) => (
            <Button
              {...triggerProps()}
              class={clsx(
                "group/select-trigger flex w-full items-center gap-1 px-2",
                props.triggerClass
              )}
              variant="secondary"
              disabled={props.disabled}
            >
              <Show when={selectedIcon()} keyed>
                {(icon) => <OptionIcon icon={icon} />}
              </Show>
              <ArkSelect.ValueText
                class="min-w-0 flex-1 truncate pr-1 text-start group-data-[placeholder-shown]/select-trigger:text-base-400"
                placeholder={props.placeholder || "Select"}
              />
              <ArkSelect.Indicator class="i-lucide:chevrons-up-down ml-auto shrink-0 text-base-400" />
            </Button>
          )}
        />
      </ArkSelect.Control>
      <PresencePortal portal={props.portal}>
        <ArkSelect.Positioner class="z-50 select-none">
          <ArkSelect.Content
            asChild={(contentProps) => (
              <Card
                {...contentProps()}
                shade
                class={clsx(
                  ":base-2: z-50 flex w-max min-w-[max(var(--reference-width),8rem)] max-w-[var(--available-width)] transform flex-col select-none rounded-[0.625rem] bg-base-0 p-1 pointer-events-auto shadow-gray-900/8 dark:shadow-black/40 transition duration-200",
                  "data-[state=open]:visible data-[state=open]:translate-y-0 data-[state=open]:opacity-100",
                  "data-[state=closed]:invisible data-[state=closed]:opacity-0 data-[state=closed]:!shadow-none"
                )}
                style={{ "transform-origin": "var(--transform-origin)" }}
              >
                <div class="min-w-0 flex-1 overflow-auto scrollbar-sm">
                  <div class="flex w-full flex-col gap-0.5">
                    <For each={props.options}>
                      {(option) => {
                        const selected = () => props.value === option.value;

                        return (
                          <ArkSelect.Item
                            item={option}
                            class={clsx(
                              "relative flex w-full cursor-pointer items-center justify-start gap-1 rounded-md px-1 py-0.5 outline-none",
                              selected()
                                ? "group/select-item"
                                : "media-mouse:data-[highlighted]:bg-base-100 dark:media-mouse:data-[highlighted]:bg-base-150"
                            )}
                          >
                            <Show when={selected()}>
                              <div class="absolute inset-0 -z-1 rounded-md bg-gradient-to-tr opacity-10 dark:opacity-20 media-mouse:group-data-[highlighted]/select-item:opacity-100 pointer-events-none" />
                            </Show>
                            <Show when={option.icon} keyed>
                              {(icon) => <OptionIcon icon={icon} selected={selected()} />}
                            </Show>
                            <ArkSelect.ItemText
                              title={option.label}
                              class={clsx(
                                "min-w-0 flex-1 px-1 text-start text-sm truncate",
                                selected()
                                  ? "bg-gradient-to-tr bg-clip-text text-transparent media-mouse:group-data-[highlighted]/select-item:text-white media-mouse:group-data-[highlighted]/select-item:from-white media-mouse:group-data-[highlighted]/select-item:to-white"
                                  : "text-base-700"
                              )}
                            >
                              {option.label}
                            </ArkSelect.ItemText>
                          </ArkSelect.Item>
                        );
                      }}
                    </For>
                  </div>
                </div>
              </Card>
            )}
          />
        </ArkSelect.Positioner>
      </PresencePortal>
    </ArkSelect.Root>
  );
};

export { Select };
export type { Option };
