import { FeatureDescription, type FeatureContentProps } from "./feature-description";
import { Card } from "@andesine/components/primitives";
import { type Component, type JSX } from "solid-js";

interface FeatureCardProps extends FeatureContentProps {
  graphic: Component;
  entryDelay?: number;
  marker?: JSX.Element;
}

const FeatureCard: Component<FeatureCardProps> = (props) => (
  <article class="h-full" data-entry="up" data-entry-delay={props.entryDelay}>
    <Card shade class="flex h-full flex-col overflow-hidden bg-white! p-0">
      <div class="px-2 pt-2">
        <props.graphic />
      </div>
      {/* The editor's `my-2` gap between an image block and the next block. */}
      <div class="px-6 pb-6 pt-2">
        <FeatureDescription title={props.title} text={props.text} marker={props.marker} />
      </div>
    </Card>
  </article>
);

export { FeatureCard, type FeatureCardProps };
