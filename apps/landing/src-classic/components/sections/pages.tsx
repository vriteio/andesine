import { FeatureCard, type FeatureCardProps } from "../shared/feature-card";
import { HostedSiteGraphic } from "../shared/feature-graphics";
import {
  TemplateGraphic,
  SiteSearchGraphic,
  BrandGraphic,
  DomainGraphic
} from "../shared/feature-graphics/site";
import { Screenshot, type ScreenshotImage } from "../shared/screenshot";
import { Section } from "../shared/section";
import { type Component, For } from "solid-js";

interface PagesReferenceProps {
  screenshot: ScreenshotImage;
}

const publishOptions: FeatureCardProps[] = [
  {
    title: "Live in a click.",
    text: "Turn your docs into a site in one click. Every update goes live when you publish.",
    graphic: HostedSiteGraphic
  },
  {
    title: "Make it your own.",
    text: "Start from our open-source template and shape every page to fit your product.",
    graphic: TemplateGraphic
  }
];
const siteFeatures: FeatureCardProps[] = [
  {
    title: "Answers, not just results.",
    text: "Readers and their browser agents ask questions and get answers with sources.",
    graphic: SiteSearchGraphic
  },
  {
    title: "Looks like you.",
    text: "Your logo, colors, and links on every page.",
    graphic: BrandGraphic
  },
  {
    title: "On your domain.",
    text: "Serve your docs from your own address.",
    graphic: DomainGraphic
  }
];

const PagesOptions: Component = () => (
  <Section
    id="pages-options-title"
    title="Two ways to go live."
    subtitle="Let us run it, or make it your own."
  >
    <div class="grid gap-4 md:grid-cols-2">
      <For each={publishOptions}>
        {(option, index) => <FeatureCard {...option} entryDelay={index() * 125} />}
      </For>
    </div>
  </Section>
);
const PagesFeatures: Component = () => (
  <Section
    id="pages-features-title"
    title="Everything readers need."
    subtitle="Without the extra work."
  >
    <div class="grid gap-4 md:grid-cols-3">
      <For each={siteFeatures}>
        {(feature, index) => <FeatureCard {...feature} entryDelay={index() * 125} />}
      </For>
    </div>
  </Section>
);
const PagesReference: Component<PagesReferenceProps> = (props) => (
  <Section
    id="pages-reference-title"
    title="API docs, side by side."
    subtitle="Your API reference lives right next to your guides."
  >
    <Screenshot
      image={props.screenshot}
      label="API reference page on an Andesine Pages site"
      fade
    />
  </Section>
);
export { PagesOptions, PagesFeatures, PagesReference };
