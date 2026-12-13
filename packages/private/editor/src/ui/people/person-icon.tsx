import { type Component, Show } from "solid-js";

interface PersonIconProps {
  image?: string;
}

const PersonIcon: Component<PersonIconProps> = (props) => {
  return (
    <div class="flex h-6 w-6 shrink-0 items-center justify-center">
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
