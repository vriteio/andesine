import clsx from "clsx";
import type { Component } from "solid-js";

interface MentionLabelProps {
  name?: string;
}

const LABEL_ICON_CLASS =
  "-my-0.5 inline-flex h-[calc(1lh+0.25rem)] w-[calc(1lh+0.25rem)] items-center justify-center align-top";
const MENTION_ICON_CLASS =
  "h-[0.875em] w-[0.875em] text-base-400 group-hover/mention:text-base-500 group-data-[selected]/mention:bg-gradient-to-tr";

const MentionLabel: Component<MentionLabelProps> = (props) => {
  return (
    <>
      <span class={LABEL_ICON_CLASS}>
        <span class={clsx(MENTION_ICON_CLASS, "i-lucide:at-sign")} />
      </span>
      {props.name ?? "Unknown"}
    </>
  );
};

export { LABEL_ICON_CLASS, MENTION_ICON_CLASS, MentionLabel };
