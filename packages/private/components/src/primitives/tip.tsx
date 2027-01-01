import { autoUpdate, computePosition, flip, offset, type Placement, shift } from "@floating-ui/dom";
import clsx from "clsx";
import { createEffect, createSignal, For, onCleanup, type ParentComponent, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Card } from "./card";

interface TipAction {
  label: string;
  icon: string;
  onClick(): void;
}
interface TipProps {
  opened: boolean;
  title: string;
  icon: string;
  text: string;
  actions: TipAction[];
  /** In place of the children, for elements rendered elsewhere. */
  anchor?: HTMLElement;
  placement?: Placement;
  class?: string;
  onOpen?(): void;
  onClose(): void;
}

const Tip: ParentComponent<TipProps> = (props) => {
  const [anchorRef, setAnchorRef] = createSignal<HTMLElement>();
  const [cardRef, setCardRef] = createSignal<HTMLElement>();

  createEffect(() => {
    const anchor = props.anchor ?? anchorRef();
    const card = cardRef();
    const placement = props.placement ?? "bottom";

    if (!props.opened || !anchor || !card) return;

    const updatePosition = async () => {
      const { x, y } = await computePosition(anchor, card, {
        placement,
        strategy: "fixed",
        middleware: [offset(6), flip(), shift({ padding: 8 })]
      });

      Object.assign(card.style, { left: `${x}px`, top: `${y}px` });
    };

    // On click, as a touch that scrolls also starts with a press.
    const closeOnClick = (event: MouseEvent) => {
      if (!card.contains(event.target as Node)) props.onClose();
    };

    document.addEventListener("click", closeOnClick, true);
    onCleanup(autoUpdate(anchor, card, updatePosition));
    onCleanup(() => document.removeEventListener("click", closeOnClick, true));
  });

  createEffect(() => {
    if (props.opened) props.onOpen?.();
  });

  return (
    <>
      <div ref={setAnchorRef} class={clsx(":base: min-w-0", props.class)}>
        {props.children}
      </div>
      <Show when={props.opened}>
        <Portal>
          <Card
            ref={setCardRef}
            role="status"
            shade
            class=":base-2: fixed left-0 top-0 z-40 flex w-66 select-none flex-col gap-0.5 rounded-[0.625rem] bg-base-0 p-1"
            // Portals pass events to the parent component, e.g. the explorer.
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div class=":base: flex items-center gap-1 px-1 py-0.5">
              <div class={clsx("h-4.5 w-4.5 shrink-0 bg-gradient-to-tr", props.icon)} />
              <span class=":base: px-1 text-sm font-medium text-base-700">{props.title}</span>
            </div>
            <p class=":base: relative m-0 pb-1 pl-7.5 pr-1 text-sm leading-5 text-base-500 [text-wrap:balance]">
              <span class=":base: absolute bottom-1 left-3.25 top-0 w-px -translate-x-1/2 bg-base-200" />
              {props.text}
            </p>
            <For each={props.actions}>
              {(action) => (
                <button
                  type="button"
                  class=":base: flex w-full items-center gap-1 rounded-md px-1 py-0.5 outline-none @hover:bg-base-100 focus-visible:bg-base-100 dark:@hover:bg-base-150 dark:focus-visible:bg-base-150"
                  onClick={() => action.onClick()}
                >
                  <div class={clsx("h-4.5 w-4.5 shrink-0 text-base-500", action.icon)} />
                  <span class=":base: min-w-0 flex-1 truncate px-1 text-start text-sm text-base-700">
                    {action.label}
                  </span>
                </button>
              )}
            </For>
          </Card>
        </Portal>
      </Show>
    </>
  );
};

export { Tip };
