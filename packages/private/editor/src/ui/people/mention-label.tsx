import type { Component } from "solid-js";

interface MentionLabelProps {
  name?: string;
}

/** An `@` icon in a square as high as the mention's backdrop (line and padding), and the name. */
const MentionLabel: Component<MentionLabelProps> = (props) => {
  return (
    <>
      <span class="-my-0.5 inline-flex h-[calc(1lh+0.25rem)] w-[calc(1lh+0.25rem)] items-center justify-center align-top">
        <span class="i-lucide:at-sign h-[0.875em] w-[0.875em] text-base-400 group-hover/mention:text-base-500 group-data-[selected]/mention:bg-gradient-to-tr" />
      </span>
      {props.name ?? "Unknown"}
    </>
  );
};

export { MentionLabel };
