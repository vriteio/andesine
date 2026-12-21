import clsx from "clsx";
import { Card } from "../card";
import { Dropdown } from "../dropdown";
import { Fragment } from "../fragment";
import {
  type ComponentProps,
  createEffect,
  createMemo,
  createSignal,
  For,
  type JSX,
  type ParentComponent,
  Show,
  splitProps
} from "solid-js";
import { Dynamic } from "solid-js/web";
import { PresencePortal } from "../presence-portal";
import { Shortcut } from "../shortcut";
import { Spinner } from "../spinner";
import { Menu, useMenuContext } from "@ark-ui/solid/menu";
import { Tooltip } from "../tooltip";
import { createMediaQuery } from "@solid-primitives/media";
import { type MobileMenuNavigation, MobileMenuItems } from "./dropdown-menu-mobile";
import {
  addIndices,
  flattenWithSeparators,
  isJSXFactory,
  type MenuItem
} from "../dropdown-menu-items";

interface DropdownMenuProps<O extends MenuItem> extends Omit<
  ComponentProps<typeof Dropdown>,
  "children"
> {
  items: Array<O | (() => JSX.Element)> | Array<Array<O | (() => JSX.Element)>>;
  /** The sub-menus' card props; `cardProps` by default. */
  subMenuCardProps?: Partial<ComponentProps<typeof Card>>;
}

interface MenuItemsProps<O extends MenuItem> {
  items: Array<"separator" | (O & { value: string }) | (() => JSX.Element)>;
  onClose(): void;
  cardProps?: Partial<ComponentProps<typeof Card>>;
  portal?: boolean;
  portalMount?: Node;
}

/** Custom content, e.g. a form; the pointer or the focus in it clears the items' highlight. */
const CustomMenuContent: ParentComponent = (props) => {
  const menu = useMenuContext();

  return (
    <div
      class="contents"
      onPointerEnter={() => menu().setHighlightedValue("")}
      onFocusIn={() => menu().setHighlightedValue("")}
    >
      {props.children}
    </div>
  );
};

const MenuItems = <O extends MenuItem>(props: MenuItemsProps<O>) => (
  <For each={props.items}>
    {(optionOrSeparator) => {
      if (optionOrSeparator === "separator") {
        return <Menu.Separator class="my-0.5 h-px bg-base-200" />;
      }

      if (isJSXFactory(optionOrSeparator)) {
        return <CustomMenuContent>{optionOrSeparator()}</CustomMenuContent>;
      }

      const option = optionOrSeparator as O & { value: string };
      const [loading, setLoading] = createSignal(false);

      if (option.type === "header") {
        return (
          <CustomMenuContent>
            <div class="flex min-h-10 flex-col justify-center px-1 py-1 md:min-h-0 md:py-0.5">
              <span class="truncate text-sm leading-4 text-base-500 md:text-xs md:leading-tight">
                {option.label}
              </span>
            </div>
          </CustomMenuContent>
        );
      }

      if (option.items) {
        const subOptions = createMemo(() => {
          return flattenWithSeparators(addIndices(option.items!, `${option.value}-`));
        });

        return (
          <Menu.Root
            positioning={{ placement: "right-start", offset: { mainAxis: 0 } }}
            unmountOnExit
            lazyMount
            loopFocus
          >
            <Menu.TriggerItem
              // The portal passes clicks to its host, e.g. an explorer row.
              onClick={(event) => event.stopPropagation()}
              class={clsx(
                "w-full flex items-center gap-1 justify-start px-1 py-0.5 rounded-md cursor-pointer outline-none",
                option.color === "danger"
                  ? "media-mouse:data-[highlighted]:bg-red-600 media-mouse:data-[highlighted]:bg-opacity-10"
                  : "media-mouse:data-[highlighted]:bg-base-100 dark:media-mouse:data-[highlighted]:bg-base-150"
              )}
            >
              <Show when={option.icon}>
                <div
                  class={clsx(
                    "h-4.5 w-4.5",
                    typeof option.icon === "string" && option.icon,
                    option.color === "danger" ? "text-red-500" : "text-base-500"
                  )}
                >
                  {typeof option.icon === "function" && <Dynamic component={option.icon} />}
                </div>
              </Show>
              <div class="px-1 flex min-w-0 flex-1 gap-4 items-center">
                <span
                  title={option.label}
                  class={clsx(
                    "min-w-0 flex-1 text-start text-sm truncate",
                    option.color === "danger" ? "text-red-500" : "text-base-700"
                  )}
                >
                  {option.label}
                </span>
                <Show when={!option.hideChevron}>
                  <div class="h-4 w-4 i-lucide-chevron-right text-base-400" />
                </Show>
              </div>
            </Menu.TriggerItem>
            <PresencePortal portal={props.portal} mount={props.portalMount}>
              <Menu.Positioner>
                <Menu.Content
                  asChild={(contentProps) => (
                    <Card
                      {...contentProps()}
                      {...(props.cardProps || {})}
                      shade={props.cardProps?.shade ?? true}
                      class={clsx(
                        `:base-2: z-50 flex flex-col p-1 transform min-w-32 rounded-[0.625rem] pointer-events-auto transition duration-150 shadow-gray-900/8 dark:shadow-black/40 min-w-48 bg-base-0`,
                        option.subMenuClass ?? props.cardProps?.class
                      )}
                      style={{
                        "transform-origin": "var(--transform-origin)",
                        ...(props.cardProps?.style || {})
                      }}
                    >
                      <div class="overflow-auto scrollbar-sm flex-1 min-w-0">
                        <div class="flex flex-col w-full gap-0.5">
                          <MenuItems
                            items={subOptions()}
                            onClose={props.onClose}
                            cardProps={props.cardProps}
                            portal={props.portal}
                            portalMount={props.portalMount}
                          />
                        </div>
                      </div>
                    </Card>
                  )}
                />
              </Menu.Positioner>
            </PresencePortal>
          </Menu.Root>
        );
      }

      return (
        <Dynamic
          component={typeof option.disabled === "string" ? Tooltip : Fragment}
          content={typeof option.disabled === "string" ? option.disabled : undefined}
          placement="right"
          offset={{ mainAxis: 2 }}
        >
          <Menu.Item
            value={option.value}
            disabled={Boolean(option.disabled) || loading()}
            onClick={(event) => {
              event.stopPropagation();
            }}
            onSelect={() => {
              const result = option.onClick?.();

              if (result instanceof Promise) {
                setLoading(true);
                void result.finally(() => {
                  setLoading(false);
                  if (option.closeOnSelect !== false) props.onClose();
                });
              } else if (option.closeOnSelect !== false) {
                props.onClose();
              }
            }}
            closeOnSelect={false}
            class={clsx(
              "relative w-full flex items-center gap-1 justify-start px-1 py-0.5 rounded-md cursor-pointer outline-none",
              (option.disabled || loading()) && "cursor-not-allowed opacity-70",
              option.selected && "relative group/menu-item",
              !option.selected &&
                !loading() &&
                (option.color === "danger"
                  ? "media-mouse:data-[highlighted]:bg-red-600 media-mouse:data-[highlighted]:bg-opacity-10"
                  : "media-mouse:data-[highlighted]:bg-base-100 dark:media-mouse:data-[highlighted]:bg-base-150")
            )}
          >
            {/* While loading, a spinner replaces the icon, or covers an item without one. */}
            <div class={clsx("contents", loading() && !option.icon && "invisible")}>
              <Show when={option.selected}>
                <div class="absolute inset-0 -z-1 rounded-md bg-gradient-to-tr opacity-10 dark:opacity-20 media-mouse:group-data-[highlighted]/menu-item:opacity-100 pointer-events-none" />
              </Show>
              <Show when={option.icon}>
                <Show
                  when={!loading()}
                  fallback={<Spinner class="h-4.5 w-4.5 shrink-0 text-base-500" />}
                >
                  <div
                    class={clsx(
                      "h-4.5 w-4.5",
                      typeof option.icon === "string" && option.icon,
                      option.selected
                        ? typeof option.icon === "function"
                          ? "bg-gradient-to-tr bg-clip-text text-transparent from-secondary via-primary to-secondary media-mouse:group-data-[highlighted]/menu-item:text-white media-mouse:group-data-[highlighted]/menu-item:from-white media-mouse:group-data-[highlighted]/menu-item:via-white media-mouse:group-data-[highlighted]/menu-item:to-white"
                          : "bg-gradient-to-tr media-mouse:group-data-[highlighted]/menu-item:text-white media-mouse:group-data-[highlighted]/menu-item:from-white media-mouse:group-data-[highlighted]/menu-item:to-white"
                        : option.color === "danger"
                          ? "text-red-500"
                          : "text-base-500"
                    )}
                  >
                    {typeof option.icon === "function" && option.icon()}
                  </div>
                </Show>
              </Show>
              <div class="px-1 flex min-w-0 flex-1 gap-4">
                <span
                  title={option.label}
                  class={clsx(
                    "min-w-0 flex-1 text-start text-sm truncate",
                    option.selected
                      ? "bg-gradient-to-tr bg-clip-text text-transparent media-mouse:group-data-[highlighted]/menu-item:text-white media-mouse:group-data-[highlighted]/menu-item:from-white media-mouse:group-data-[highlighted]/menu-item:to-white"
                      : option.color === "danger"
                        ? "text-red-500"
                        : "text-base-700"
                  )}
                >
                  {option.label}
                </span>
                <Show when={option.shortcut}>
                  <Shortcut class="opacity-50 font-mono text-[90%]" shortcut={option.shortcut!} />
                </Show>
              </div>
            </div>
            <Show when={loading() && !option.icon}>
              <div
                class={clsx(
                  "absolute inset-0 flex items-center justify-center p-1.5",
                  option.color === "danger" ? "bg-red-600 bg-opacity-10" : "bg-base-100"
                )}
              >
                <Spinner
                  class={clsx(
                    "h-full",
                    option.color === "danger" ? "text-red-500" : "text-base-500"
                  )}
                />
              </div>
            </Show>
          </Menu.Item>
        </Dynamic>
      );
    }}
  </For>
);
const DropdownMenu = <O extends MenuItem>(props: DropdownMenuProps<O>) => {
  const md = createMediaQuery("(min-width: 768px)");
  const [localProps, dropdownProps] = splitProps(props, [
    "items",
    "opened",
    "setOpened",
    "placement",
    "cardProps",
    "subMenuCardProps",
    "portal",
    "portalMount",
    "title"
  ]);
  const [opened, setOpened] = createSignal(localProps.opened || false);
  const [mobileNavigation, setMobileNavigation] = createSignal<MobileMenuNavigation>();
  const flattenOptionsAndSeparators = createMemo(() => {
    return flattenWithSeparators(addIndices(localProps.items));
  });

  createEffect(() => {
    if (typeof localProps.opened !== "undefined") {
      setOpened(localProps.opened);
    }
  });
  createEffect(() => {
    localProps.setOpened?.(opened());
  });

  return (
    <Dropdown
      {...dropdownProps}
      placement={localProps.placement || "bottom-end"}
      cardProps={{
        ...localProps.cardProps,
        class: clsx(":base-2: min-w-48 bg-base-0", localProps.cardProps?.class)
      }}
      opened={opened()}
      portal={localProps.portal}
      portalMount={localProps.portalMount}
      title={localProps.title}
      mobileNavigationBackAvailable={mobileNavigation()?.backAvailable}
      mobileNavigationTitle={mobileNavigation()?.destinationTitle}
      onMobileNavigationBack={() => mobileNavigation()?.onBack()}
      setOpened={setOpened}
    >
      <Show
        when={!md()}
        fallback={
          <div class="flex flex-col w-full gap-0.5">
            <MenuItems
              items={flattenOptionsAndSeparators()}
              onClose={() => setOpened(false)}
              cardProps={localProps.subMenuCardProps ?? localProps.cardProps}
              portal={localProps.portal}
              portalMount={localProps.portalMount}
            />
          </div>
        }
      >
        <MobileMenuItems
          items={flattenOptionsAndSeparators()}
          opened={opened()}
          title={localProps.title}
          onClose={() => setOpened(false)}
          onNavigationChange={setMobileNavigation}
        />
      </Show>
    </Dropdown>
  );
};

export { DropdownMenu };
export type { MenuItem };
