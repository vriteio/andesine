import clsx from "clsx";
import { type Component, Show } from "solid-js";

interface PersonIconProps {
  image?: string;
  /** The box's size; `h-6 w-6` by default. */
  class?: string;
}

const PersonIcon: Component<PersonIconProps> = (props) => {
  return (
    <div class={clsx("flex shrink-0 items-center justify-center", props.class ?? "h-6 w-6")}>
      <Show
        when={props.image}
        fallback={<div class="i-lucide:circle-user h-5 w-5 text-base-400" />}
      >
        {(image) => <img src={image()} alt="" class="h-5 w-5 rounded-md object-cover" />}
      </Show>
    </div>
  );
};

export { PersonIcon };
