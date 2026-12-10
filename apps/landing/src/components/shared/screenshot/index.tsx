import styles from "./styles.module.scss";
import { Card } from "@andesine/components/primitives";
import { type Component } from "solid-js";
import clsx from "clsx";

interface ScreenshotImage {
  src: string;
  srcset: string;
  width: number;
  height: number;
}

interface ScreenshotProps {
  image: ScreenshotImage;
  label: string;
  class?: string;
  imageClass?: string;
  eager?: boolean;
  fade?: boolean;
  entry?: "screenshot" | "hero";
  entryDelay?: number;
}

const Screenshot: Component<ScreenshotProps> = (props) => (
  <div
    class={clsx("bg-gray-50 relative rounded-xl! md:rounded-2xl!", props.class)}
    data-entry={props.entry || "screenshot"}
    data-entry-delay={props.entryDelay}
  >
    <Card
      shade
      class={clsx(
        "h-full w-full overflow-hidden bg-white! p-0 rounded-xl! md:rounded-2xl!",
        props.fade && styles.fade
      )}
    >
      <img
        src={props.image.src}
        srcset={props.image.srcset}
        width={props.image.width}
        height={props.image.height}
        alt={props.label}
        loading={props.eager ? "eager" : "lazy"}
        fetchpriority={props.eager ? "high" : undefined}
        decoding="async"
        class={clsx("block h-auto w-full", props.imageClass)}
      />
    </Card>
  </div>
);

export { Screenshot, type ScreenshotImage };
