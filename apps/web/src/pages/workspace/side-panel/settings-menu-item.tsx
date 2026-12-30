import clsx from "clsx";
import { A } from "@solidjs/router";
import { type Component, Show } from "solid-js";
import { Dynamic } from "solid-js/web";
import { ExtensionIcon, type ExtensionIconSource } from "#web/components/extensions/extension-icon";

interface SettingsMenuItem {
  icon: string;
  /** Replaces `icon` with the extension's own icon. */
  extensionIcon?: ExtensionIconSource | null;
  label: string;
  /** A link, or a button with `onClick`, e.g. in an extension's navigation. */
  href?: string;
  onClick?(): void;
  active?: boolean;
  visible?: boolean;
  /** Marks a setting that needs attention. */
  indicator?: boolean;
  subItems?: SettingsMenuItem[];
}

interface SettingsMenuItemRowProps {
  item: SettingsMenuItem;
  nested?: boolean;
  activeBackground?: boolean;
}

const SettingsMenuItemRow: Component<SettingsMenuItemRowProps> = (props) => (
  <Dynamic
    component={props.item.href ? A : "button"}
    href={props.item.href}
    type={props.item.href ? undefined : "button"}
    onClick={props.item.onClick}
    class={clsx(
      ":base: group relative flex min-h-7.5 w-full flex-1 select-none items-center gap-1 overflow-hidden rounded-r-lg pl-0.75 text-left font-medium text-row focus:outline-none",
      !props.nested && ":base: rounded-l-lg",
      !props.item.active &&
        ":base: @hover:bg-gradient-to-r @hover:from-base-500/10 @hover:to-transparent"
    )}
  >
    <Show when={props.item.active && (props.activeBackground ?? true)}>
      <div
        class={clsx(
          "pointer-events-none absolute inset-0 rounded-r-lg bg-gradient-to-r from-secondary via-primary to-transparent opacity-10 dark:opacity-20",
          !props.nested && "rounded-l-lg"
        )}
      />
    </Show>
    <div class="relative flex h-6 w-6 items-center justify-center">
      <Show
        when={props.item.extensionIcon}
        fallback={
          <div
            class={clsx(
              "h-5 w-5 text-base-400",
              props.item.icon,
              props.item.active && "bg-gradient-to-tr"
            )}
          />
        }
      >
        {(source) => (
          <ExtensionIcon
            name={source().name}
            icon={source().icon}
            iconStyles={source().iconStyles}
            class={clsx("h-5 w-5 text-base-400", props.item.active && "bg-gradient-to-tr")}
          />
        )}
      </Show>
    </div>
    <span class="relative min-w-0 flex-1 truncate" title={props.item.label}>
      {props.item.label}
    </span>
    <Show when={props.item.indicator}>
      <div class="relative mr-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500" />
    </Show>
  </Dynamic>
);

export { SettingsMenuItemRow };
export type { SettingsMenuItem };
