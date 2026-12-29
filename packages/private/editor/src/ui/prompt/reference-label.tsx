import clsx from "clsx";
import type { Component } from "solid-js";
import { LABEL_ICON_CLASS, MENTION_ICON_CLASS } from "#editor/ui/people";

interface ReferenceLabelProps {
  name: string;
  icon: string;
}

const ReferenceLabel: Component<ReferenceLabelProps> = (props) => (
  <>
    <span class={LABEL_ICON_CLASS}>
      <span class={clsx(MENTION_ICON_CLASS, props.icon)} />
    </span>
    <span class="inline-block max-w-40 truncate align-top" title={props.name}>
      {props.name}
    </span>
  </>
);

export { ReferenceLabel };
