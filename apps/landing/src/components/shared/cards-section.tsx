import { type FeatureCardProps } from "./feature-card";
import { Section } from "./section";
import { CardStrip } from "./card-strip";
import { type Component } from "solid-js";

interface CardsSectionProps {
  id: string;
  title: string;
  subtitle: string;
  cards: FeatureCardProps[];
}

const CardsSection: Component<CardsSectionProps> = (props) => (
  <Section id={props.id} title={props.title} subtitle={props.subtitle}>
    <CardStrip id={`${props.id}-strip`} label={props.title} cards={props.cards} />
  </Section>
);

export { CardsSection };
