import { type Component, type JSX, Show } from "solid-js";
import clsx from "clsx";

interface FeatureContentProps {
  title: string;
  text: string;
}

interface FeatureDescriptionProps extends FeatureContentProps {
  marker?: JSX.Element;
  class?: string;
}

const FeatureDescription: Component<FeatureDescriptionProps> = (props) => (
  <div class={props.class}>
    <Show when={props.marker}>
      <div aria-hidden="true" class="flex items-center gap-3">
        {props.marker}
        <span class="h-px flex-1 bg-gray-200" />
      </div>
    </Show>
    {/* The editor's H3 and paragraph blocks, with its `my-2` gap between them. */}
    <h3
      class={clsx(
        "text-xl font-semibold leading-[1.6] [font-kerning:none] lt-md:text-[1rem]",
        props.marker && "mt-2"
      )}
    >
      {props.title}
    </h3>
    <p class="mt-2 text-base leading-7 [font-kerning:none]">{props.text}</p>
  </div>
);

export { FeatureDescription, type FeatureContentProps };
