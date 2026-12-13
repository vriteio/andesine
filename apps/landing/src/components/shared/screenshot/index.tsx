import styles from "./styles.module.scss";
import type { ScreenshotDetail } from "./details";
import { Card } from "@andesine/components/primitives";
import { type Component } from "solid-js";
import clsx from "clsx";

interface ScreenshotImage {
  src: string;
  srcset: string;
  darkSrcset: string;
  largeSrc: string;
  largeSrcset: string;
  darkLargeSrcset: string;
  width: number;
  height: number;
  details: ScreenshotDetail[];
}

interface FramedScreenshotProps {
  image: ScreenshotImage;
  label: string;
  eager?: boolean;
}

interface ScreenshotProps {
  image: ScreenshotImage;
  label: string;
  class?: string;
  imageClass?: string;
  eager?: boolean;
  fade?: boolean;
}

const Screenshot: Component<ScreenshotProps> = (props) => (
  <div class={clsx("bg-base-50 relative rounded-xl! md:rounded-2xl!", props.class)}>
    <Card
      shade
      class={clsx(
        "h-full w-full overflow-hidden bg-base-0! p-0 rounded-xl! md:rounded-2xl!",
        props.fade && styles.fade
      )}
    >
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset={props.image.darkSrcset} />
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
      </picture>
    </Card>
  </div>
);

// A framed image block, with the editor's caption; `ScreenshotDialog` enlarges it, else the link opens the image.
const FramedScreenshot: Component<FramedScreenshotProps> = (props) => (
  <figure class="not-prose my-2">
    <a
      href={props.image.largeSrc}
      data-astro-reload
      data-screenshot={props.label}
      data-screenshot-image={JSON.stringify(props.image)}
      aria-label={`Enlarge: ${props.label}`}
      class="block cursor-zoom-in rounded-[1.125rem] border border-base-200 bg-base-50 p-1.5 md:rounded-[1.625rem] md:p-2.5"
    >
      <Screenshot image={props.image} label={props.label} eager={props.eager} />
    </a>
    <figcaption class="mt-2 text-center text-sm text-base-400">{props.label}</figcaption>
  </figure>
);

export { FramedScreenshot, Screenshot, type ScreenshotImage };
