import { Section } from "../shared/section";
import { links } from "../../links";
import { type Component } from "solid-js";
import clsx from "clsx";

interface CallToActionProps {
  title?: string;
  subtitle?: string;
  secondaryTitle?: string;
  secondaryText?: string;
  secondaryLink?: string;
  secondaryIcon?: string;
}

interface LinkCardProps {
  link: string;
  title: string;
  text: string;
  icon: string;
  primary?: boolean;
}

// The Pages template's link card; the primary one is a gradient card with white content.
const LinkCard: Component<LinkCardProps> = (props) => (
  <div>
    <a
      href={props.link}
      target={props.link.startsWith("http") ? "_blank" : undefined}
      class={clsx(
        "flex h-full flex-col gap-2 rounded-xl p-4 transition-[background-color,background-position] duration-200 ease-out",
        // The primary button's gradient, outline, and hover shift.
        props.primary
          ? "bg-gradient-to-tr from-secondary via-primary to-secondary bg-[length:125%_auto] text-white shadow-md shadow-tertiary/25 outline outline-1 -outline-offset-1 outline-tertiary @hover:bg-right focus-visible:bg-right"
          : "border border-base-200 bg-base-0 shadow-[0_0_12px_0px] shadow-gray-900/8 dark:shadow-black/40 @hover:bg-base-100 dark:@hover:bg-base-150 focus-visible:bg-base-100 dark:focus-visible:bg-base-150"
      )}
    >
      <span
        aria-hidden="true"
        class={clsx("h-6 w-6", props.primary ? "bg-white" : "bg-gradient-to-tr", props.icon)}
      />
      <span
        class={clsx(
          "flex items-center gap-1 font-semibold",
          props.primary ? "text-white" : "text-base-900"
        )}
      >
        {props.title}
        <span
          aria-hidden="true"
          class={clsx(
            "i-lucide:arrow-right h-4 w-4",
            props.primary ? "text-white/60" : "text-base-400"
          )}
        />
      </span>
      <span class={clsx("text-sm", props.primary ? "text-white/80" : "text-base-500")}>
        {props.text}
      </span>
    </a>
  </div>
);
const CallToAction: Component<CallToActionProps> = (props) => (
  <Section
    id="cta-title"
    title={props.title ?? "Bring your content together."}
    subtitle={props.subtitle ?? "Start free in the cloud, or host it yourself."}
    class="grid gap-4 @xl:grid-cols-2"
  >
    <LinkCard
      primary
      link={links.cloudSignUp}
      icon="i-lucide:rocket"
      title="Get started free"
      text="Free plan in the cloud. No card needed."
    />
    <LinkCard
      link={props.secondaryLink ?? links.repository}
      icon={props.secondaryIcon ?? "i-mdi:github"}
      title={props.secondaryTitle ?? "Explore on GitHub"}
      text={props.secondaryText ?? "Read the code, and follow each release."}
    />
  </Section>
);

export { CallToAction };
