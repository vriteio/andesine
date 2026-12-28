import { Spinner } from "@andesine/components";
import { StepRow } from "@andesine/editor/prompt";
import clsx from "clsx";
import { type Component, createMemo, For, Show } from "solid-js";
import { getStepText, type StepNode } from "./turns";

interface StepItemProps {
  node: StepNode;
  state: StepState;
  active: boolean;
}
interface SwapLabelProps {
  label: string;
  active?: boolean;
}
interface SwapItem {
  text: string;
}

type StepState = "done" | "failed" | "stopped";

const STEP_ICONS: Record<StepState, string> = {
  done: "i-lucide:circle-check text-base-400",
  failed: "i-lucide:circle-alert text-red-500",
  stopped: "i-lucide:circle-slash text-base-400"
};

const StepItem: Component<StepItemProps> = (props) => (
  <StepRow
    icon={
      <Show when={props.active} fallback={<div class={clsx("h-4 w-4", STEP_ICONS[props.state])} />}>
        <Spinner class="h-4 w-4 text-base-400" />
      </Show>
    }
  >
    <span class={clsx("min-w-0 truncate text-base-400", props.active && "text-shimmer")}>
      {getStepText(props.node, !props.active && props.state === "done")}
    </span>
  </StepRow>
);
const SwapLabel: Component<SwapLabelProps> = (props) => {
  const label = createMemo(() => props.label);
  // At most two, also when the label changes during a swap.
  const items = createMemo<SwapItem[]>((shown) => [...shown.slice(-1), { text: label() }], []);

  return (
    // Clipped, so moving text doesn't make the conversation scroll.
    <span class="relative grid h-8 min-w-0 items-center overflow-clip">
      <For each={items()}>
        {(item) => (
          <span
            class={clsx(
              "text-swap flex items-center",
              // Out of the layout, so only the new text sets the width.
              item === items().at(-1) ? "min-w-0" : "absolute inset-y-0 left-0 w-max"
            )}
            data-swapped={items().length > 1 ? "" : undefined}
            aria-hidden={item !== items().at(-1)}
          >
            <span class={clsx("truncate", props.active && "text-shimmer")}>{item.text}</span>
          </span>
        )}
      </For>
    </span>
  );
};

export { StepItem, SwapLabel };
