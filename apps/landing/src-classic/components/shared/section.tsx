import { type Component, type ParentComponent } from "solid-js";
import clsx from "clsx";

interface SectionHeadlineProps {
  id: string;
  title: string;
  subtitle: string;
}

interface SectionProps extends SectionHeadlineProps {
  sectionId?: string;
  class?: string;
}

const SectionHeadline: Component<SectionHeadlineProps> = (props) => (
  <div class="mx-auto max-w-3xl text-center" data-entry="up">
    <h2 id={props.id} class="display">
      {props.title}
    </h2>
    <p class="mt-4 text-lg text-gray-600">{props.subtitle}</p>
  </div>
);

const Section: ParentComponent<SectionProps> = (props) => (
  <section
    id={props.sectionId}
    aria-labelledby={props.id}
    class={clsx(
      "mx-auto w-full max-w-5xl px-4 md:px-8 relative flex flex-col gap-6 md:gap-8",
      props.class
    )}
  >
    <SectionHeadline id={props.id} title={props.title} subtitle={props.subtitle} />
    {props.children}
  </section>
);

export { Section, SectionHeadline, type SectionProps };
