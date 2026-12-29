import { Card } from "@andesine/components";
import clsx from "clsx";
import { Show, type Component } from "solid-js";

interface IdentityCardProps {
  image?: string | null;
  imageAlt: string;
  title: string;
  description?: string;
}

const IdentityCard: Component<IdentityCardProps> = (props) => (
  <Card
    color="soft"
    class={clsx(
      "mt-2 rounded-lg flex items-center gap-2 pt-1 pb-1.5 border-0 min-h-12",
      props.image ? "px-2" : "px-3"
    )}
  >
    <Show when={props.image}>
      {(image) => (
        <img
          src={image()}
          alt={props.imageAlt}
          class="h-8 w-8 shrink-0 rounded-md object-contain"
        />
      )}
    </Show>
    <div class="flex min-w-0 flex-col justify-center">
      <span class="text-sm leading-5 font-medium text-base-900 truncate">{props.title}</span>
      <Show when={props.description}>
        <span class="text-xs leading-none text-base-500 truncate">{props.description}</span>
      </Show>
    </div>
  </Card>
);

export { IdentityCard };
