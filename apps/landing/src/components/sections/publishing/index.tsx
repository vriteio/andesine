import styles from "./styles.module.scss";
import {
  ContentAPIGraphic,
  PublishingGraphic,
  HistoryGraphic,
  TransformerGraphic,
  HostedSiteGraphic,
  GitHubSyncGraphic
} from "../../shared/feature-graphics";
import { FeatureCard, type FeatureCardProps } from "../../shared/feature-card";
import { IconButton } from "@andesine/components/primitives";
import { type Component, createSignal, For, onCleanup, onMount } from "solid-js";
import clsx from "clsx";

interface PublishingProps {
  compact?: boolean;
}

interface PublishingStage extends FeatureCardProps {
  featured?: boolean;
}

const stages: PublishingStage[] = [
  {
    title: "Hosted docs sites.",
    featured: true,
    text: "Turn a collection into a documentation site with search and AI answers. Andesine builds it each time you publish.",
    graphic: HostedSiteGraphic
  },
  {
    title: "Content API.",
    featured: true,
    text: "Read documents, properties, and fragments from your website or app. Build your own content experience.",
    graphic: ContentAPIGraphic
  },
  {
    title: "Custom channels.",
    text: "Serve separate versions of the same content for previews, releases, or different apps. Choose which version each channel publishes.",
    graphic: PublishingGraphic
  },
  {
    title: "Publish the right version.",
    text: "Compare versions and restore earlier drafts. Publish a saved version to a channel while you keep editing the next one.",
    graphic: HistoryGraphic
  },
  {
    title: "Your content. Your format.",
    text: "Transform documents and custom elements into Markdown, MDX, or your own format.",
    graphic: TransformerGraphic
  },
  {
    title: "Sync with GitHub.",
    featured: true,
    text: "Keep Markdown or MDX files in your repository. Publishes become commits, and pushes update your content.",
    graphic: GitHubSyncGraphic
  }
];

const Publishing: Component<PublishingProps> = (props) => {
  const [atStart, setAtStart] = createSignal(true);
  const [atEnd, setAtEnd] = createSignal(true);
  const visibleStages = (): PublishingStage[] => {
    return props.compact ? stages.filter((stage) => stage.featured) : stages;
  };

  let viewport: HTMLDivElement | undefined;
  let track: HTMLOListElement | undefined;

  const updateControls = (): void => {
    if (!viewport) return;

    setAtStart(viewport.scrollLeft <= 1);
    setAtEnd(viewport.scrollLeft + viewport.clientWidth >= viewport.scrollWidth - 1);
  };
  const move = (direction: number): void => {
    const cards = track
      ? Array.from(track.children).filter(
          (card): card is HTMLElement => card instanceof HTMLElement
        )
      : [];

    if (!viewport || cards.length === 0) return;

    const viewportLeft = viewport.getBoundingClientRect().left;
    const scrollPadding = Number.parseFloat(getComputedStyle(viewport).scrollPaddingLeft) || 0;
    const positions = cards.map((card) => {
      return card.getBoundingClientRect().left - viewportLeft + viewport.scrollLeft - scrollPadding;
    });
    const currentIndex = positions.reduce((nearestIndex, position, index) => {
      const nearestDistance = Math.abs(positions[nearestIndex] - viewport.scrollLeft);
      const distance = Math.abs(position - viewport.scrollLeft);

      return distance < nearestDistance ? index : nearestIndex;
    }, 0);
    const targetIndex = Math.max(0, Math.min(cards.length - 1, currentIndex + direction));

    viewport.scrollTo({
      left: positions[targetIndex],
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  };

  onMount(() => {
    const observer = new ResizeObserver(updateControls);

    if (viewport) observer.observe(viewport);
    if (track) observer.observe(track);
    updateControls();
    onCleanup(() => observer.disconnect());
  });

  return (
    <div class="relative isolate flex flex-col gap-6">
      {/* Explanatory diagrams, not product screenshots or a live repository state.
          Native scrolling remains available without JavaScript. */}
      <div
        id="publishing-strip"
        ref={viewport}
        class={clsx(styles.rail, "overflow-x-auto overscroll-x-contain snap-x snap-mandatory")}
        role="region"
        aria-label="Publishing features"
        tabIndex={0}
        onScroll={updateControls}
      >
        <ol ref={track} class="grid w-max grid-flow-col auto-cols-[min(82vw,25rem)] gap-8 py-3">
          <For each={visibleStages()}>
            {(stage, index) => (
              <li class="relative min-w-0 snap-start">
                <FeatureCard
                  title={stage.title}
                  text={stage.text}
                  graphic={stage.graphic}
                  entryDelay={Math.min(index(), 2) * 125}
                />
              </li>
            )}
          </For>
        </ol>
      </div>
      <div class="flex justify-end">
        <div class="flex gap-2">
          <IconButton
            icon="i-lucide:arrow-left"
            aria-label="Previous publishing feature"
            aria-controls="publishing-strip"
            text="base"
            size="medium"
            disabled={atStart()}
            onClick={() => move(-1)}
          />
          <IconButton
            icon="i-lucide:arrow-right"
            aria-label="Next publishing feature"
            aria-controls="publishing-strip"
            text="base"
            size="medium"
            disabled={atEnd()}
            onClick={() => move(1)}
          />
        </div>
      </div>
    </div>
  );
};

export { Publishing };
