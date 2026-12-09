import { Screenshot } from "./screenshot";
import { ElementView, FragmentLabel, Properties, type Property } from "../shell/entry-blocks";
import shellStyles from "../shell/styles.module.scss";
import { links } from "../../links";
import { Button } from "@andesine/components/primitives";
import { type Component, type JSX, Show } from "solid-js";
import clsx from "clsx";

interface PageHeroProps {
  heading: string;
  highlight?: string;
  subheading: string;
  secondaryLabel?: string;
  secondaryLink?: string;
  secondaryIcon?: string;
  screenshot?: string;
  screenshotLabel?: string;
  actions?: boolean;
  properties?: Property[];
  ribbon?: JSX.Element;
}

// The page's title, summary, and actions as the top blocks of an entry.
const PageHero: Component<PageHeroProps> = (props) => (
  <>
    <Show when={props.ribbon}>
      {/* Decoration behind the hero, shown only in the pane's margins beside the column. */}
      <div
        class={clsx(
          shellStyles.ribbon,
          "not-prose pointer-events-none absolute left-1/2 top-0 -z-1 h-[30rem] w-[calc(100cqw+5rem)] -translate-x-1/2"
        )}
      >
        {props.ribbon}
      </div>
    </Show>
    <header class="not-prose relative mb-3">
      <h1 id="entry-title" class="text-4xl font-semibold leading-tight md:text-[3.25rem]">
        {props.heading}
        <Show when={props.highlight}>
          <br />
          <span class="bg-gradient-to-tr bg-clip-text font-bold text-transparent">
            {props.highlight}
          </span>
        </Show>
      </h1>
    </header>
    <FragmentLabel label="Summary" />
    <p>{props.subheading}</p>
    <Show when={props.actions !== false}>
      <ElementView class="flex flex-wrap gap-2">
        <Button link={links.cloudSignUp} variant="primary" size="medium" class="px-3">
          Start writing
        </Button>
        <Show when={props.secondaryLink}>
          {(link) => (
            <Button
              link={link()}
              target={link().startsWith("http") ? "_blank" : undefined}
              variant="secondary"
              size="medium"
              class="flex items-center gap-1.5 px-3"
            >
              <Show when={props.secondaryIcon}>
                <span aria-hidden="true" class={clsx(props.secondaryIcon, "h-5 w-5")} />
              </Show>
              {props.secondaryLabel}
            </Button>
          )}
        </Show>
      </ElementView>
    </Show>
    <Show when={props.properties}>{(properties) => <Properties properties={properties()} />}</Show>
    <FragmentLabel label="Content" />
    <Show when={props.screenshot}>
      {(screenshot) => (
        <ElementView class="pb-6">
          <Screenshot
            src={screenshot()}
            label={props.screenshotLabel ?? ""}
            width={1440}
            height={900}
            eager
            entry="hero"
          />
        </ElementView>
      )}
    </Show>
  </>
);

export { PageHero };
