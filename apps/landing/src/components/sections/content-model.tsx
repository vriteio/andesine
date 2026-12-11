import { Checklist, tableClass } from "../shared/content-blocks";
import { links } from "../../links";
import { type Component, For } from "solid-js";
import clsx from "clsx";

// The editor's property types, in its menu's order.
const propertyTypes = [
  ["Text", "Names, summaries, notes"],
  ["Number", "Prices, order, ratings"],
  ["Date", "Release and review dates"],
  ["Checkbox", "Flags like Featured"],
  ["URL", "Links to other places"],
  ["Select", "Status, category"],
  ["Multi-select", "Tags, teams"]
];

const ContentModelOrganized: Component = () => (
  <>
    <h2 id="content-model-organized-title">Organized from the start.</h2>
    <p>And consistent by design.</p>
    <Checklist
      items={[
        "Nest collections as deep as you need.",
        "Define fields once for a whole collection.",
        "Split an entry into parts, like a summary and the main text."
      ]}
    />
  </>
);
const ContentModelFields: Component = () => (
  <>
    <h2 id="content-model-fields-title">Fields for anything.</h2>
    <p>Seven types, and search by any of them.</p>
    <div class="not-prose my-2 overflow-x-auto">
      <table class={clsx("w-full", tableClass)}>
        <thead>
          <tr>
            <th>Type</th>
            <th>For</th>
          </tr>
        </thead>
        <tbody>
          <For each={propertyTypes}>
            {([type, use]) => (
              <tr>
                <td class="font-medium text-gray-700">{type}</td>
                <td>{use}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
    <p>
      Generate types from your schemas, and use them in your app.{" "}
      <a href={links.product.developers}>See the developer tools.</a>
    </p>
  </>
);

export { ContentModelFields, ContentModelOrganized };
