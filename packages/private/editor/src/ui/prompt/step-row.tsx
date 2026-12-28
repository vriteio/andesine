import clsx from "clsx";
import type { JSX, ParentComponent } from "solid-js";

interface StepRowProps {
  icon: JSX.Element;
  shaded?: boolean;
  nested?: JSX.Element;
}

const SHADED_ROW_CLASS = "-ml-1.5 rounded-l-lg pl-1.5 row-shade";

const StepRow: ParentComponent<StepRowProps> = (props) => (
  <li class="relative animate-fade-in animate-duration-200 text-sm motion-reduce:animate-none">
    <div class="absolute -bottom-1 left-2.5 top-6 w-px -translate-x-1/2 bg-base-300 [li:last-child>&]:hidden" />
    <div
      class={clsx(
        "group flex min-h-7 min-w-0 items-center gap-1.5",
        props.shaded && SHADED_ROW_CLASS
      )}
    >
      <div class="flex h-7 w-5 shrink-0 items-center justify-center self-start">{props.icon}</div>
      {props.children}
    </div>
    {props.nested}
  </li>
);

export { SHADED_ROW_CLASS, StepRow };
