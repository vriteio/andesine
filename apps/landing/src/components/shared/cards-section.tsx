import { FeatureCard, type FeatureCardProps } from "./feature-card";
import { Section } from "./section";
import { CardStrip } from "./card-strip";
import { type Component, For, Show } from "solid-js";

interface CardsSectionProps {
  id: string;
  title: string;
  subtitle: string;
  cards: FeatureCardProps[];
  columns?: 2 | 3;
}

// A section of feature cards: a scrollable strip or, for four cards, two per row.
const CardsSection: Component<CardsSectionProps> = (props) => (
  <Section id={props.id} title={props.title} subtitle={props.subtitle}>
    <Show
      when={props.columns === 2}
      fallback={<CardStrip id={`${props.id}-strip`} label={props.title} cards={props.cards} />}
    >
      <div class="grid gap-4 md:grid-cols-2">
        <For each={props.cards}>
          {(card, index) => <FeatureCard {...card} entryDelay={(index() % 2) * 125} />}
        </For>
      </div>
    </Show>
  </Section>
);

export { CardsSection };
