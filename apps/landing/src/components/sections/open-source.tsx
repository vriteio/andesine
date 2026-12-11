import { links } from "../../links";
import { ElementView } from "../shell/entry-blocks";
import { Button } from "@andesine/components/primitives";
import { type Component, Show } from "solid-js";

interface OpenSourceProps {
  stars?: number;
}

const starFormat = new Intl.NumberFormat("en", { notation: "compact" });

const OpenSource: Component<OpenSourceProps> = (props) => (
  <>
    <h2 id="open-source-title">Open by default.</h2>
    <p>Built in the open, with no lock-in. Use our cloud, or host it yourself.</p>
    <ElementView class="flex flex-wrap gap-2">
      <Button
        link={links.repository}
        target="_blank"
        variant="secondary"
        size="medium"
        class="flex items-center gap-1.5 px-3"
      >
        <span aria-hidden="true" class="i-mdi:github h-5 w-5" />
        Star on GitHub
        <Show when={props.stars}>
          {(stars) => (
            <span class="ml-0.5 flex items-center gap-1 border-l border-gray-200 pl-2 text-gray-500">
              <span aria-hidden="true" class="i-lucide:star h-4 w-4" />
              {starFormat.format(stars())}
            </span>
          )}
        </Show>
      </Button>
      <Button
        link={links.selfHosting}
        variant="secondary"
        size="medium"
        class="flex items-center gap-1.5 px-3"
      >
        <span aria-hidden="true" class="i-lucide:server h-5 w-5" />
        Host it yourself
      </Button>
    </ElementView>
    <ul>
      <li>Self-hosting includes all Pro features.</li>
      <li>Bring your own search and AI services.</li>
      <li>
        Shape it with <a href={links.product.extensions}>open extensions</a>.
      </li>
    </ul>
  </>
);

export { OpenSource };
