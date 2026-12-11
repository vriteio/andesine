import { BlockLink, Callout } from "../shared/content-blocks";
import { FragmentLabel, Properties, type Property } from "../shell/entry-blocks";
import { links } from "../../links";
import { type Component } from "solid-js";

const guideProperties: Property[] = [
  { type: "select", label: "Status", value: "Ready" },
  { type: "date", label: "Last reviewed", value: "2026-11-12" },
  { type: "multi-select", label: "Audience", value: ["Writers", "Developers"] }
];

const Workspace: Component = () => (
  <>
    <h2 id="workspace-title">Write like a doc. Structure like a database.</h2>
    <p>Editor shaped to your content, not the other way around.</p>
    <Properties properties={guideProperties} />
    <FragmentLabel label="Content" />
    <p>Fields on top, rich content below. Schemas keep them consistent.</p>
    <Callout title="Make it fit.">
      Add your own blocks, panels, and tools with{" "}
      <BlockLink href={links.product.extensions}>extensions</BlockLink>.
    </Callout>
  </>
);

export { Workspace };
