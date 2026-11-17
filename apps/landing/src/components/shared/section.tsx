import { ElementView } from "../shell/entry-blocks";
import { type ParentComponent } from "solid-js";

interface SectionProps {
  id: string;
  title: string;
  subtitle: string;
  class?: string;
}

// An entry section: H2 and paragraph blocks, then the content in an element view.
const Section: ParentComponent<SectionProps> = (props) => (
  <>
    <h2 id={props.id}>{props.title}</h2>
    <p>{props.subtitle}</p>
    <ElementView class={props.class}>{props.children}</ElementView>
  </>
);

export { Section, type SectionProps };
