import { ScrollShadow } from "@andesine/components";
import { type Component } from "solid-js";

// The editor's scroll shadow (`packages/private/editor/src/client.tsx`) over the static page's scroll container.
const PageScrollShadow: Component = () => {
  const container = document.querySelector<HTMLElement>("[data-page-scroll]");

  return <ScrollShadow scrollableContainerRef={() => container} />;
};

export { PageScrollShadow };
