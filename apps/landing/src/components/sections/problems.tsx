import { type FeatureCardProps } from "../shared/feature-card";
import {
  DocsEditorGraphic,
  StructuredContentGraphic,
  AccessControlGraphic,
  HubGraphic
} from "../shared/feature-graphics";
import { links } from "../../links";

interface Problem extends FeatureCardProps {
  icon: string;
  link: string;
}

const problems: Problem[] = [
  {
    title: "Product docs.",
    graphic: DocsEditorGraphic,
    text: "Editor for everyone. With results published, synced with Git or delivered to your site in a click.",
    icon: "i-lucide:book-open",
    link: links.useCases.documentation
  },
  {
    title: "Structured content.",
    graphic: StructuredContentGraphic,
    text: "Content and data, side by side, shaped to your schema. Strictly enforced, flexible to work with.",
    icon: "i-lucide:database",
    link: links.useCases.headlessCms
  },
  {
    title: "Team knowledge base.",
    graphic: AccessControlGraphic,
    text: "You decide who sees what. At any level, to any degree. In groups or one by one.",
    icon: "i-lucide:library",
    link: links.useCases.knowledgeBase
  },
  {
    title: "Centralized hub.",
    graphic: HubGraphic,
    text: "Don't repeat yourself. With everything in a single place, your agents will already know.",
    icon: "i-material-symbols:magic-button-outline",
    link: links.useCases.centralHub
  }
];

export { problems };
