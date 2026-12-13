import { Checklist, tableClass, withCode } from "../shared/content-blocks";
import type { FAQItem } from "./faq";
import { FramedScreenshot, type ScreenshotImage } from "../shared/screenshot";
import { type Component, For } from "solid-js";
import clsx from "clsx";

interface PagesReferenceProps {
  screenshot: ScreenshotImage;
}

const pagesFaq: FAQItem[] = [
  {
    question: "Can I use my own domain?",
    answer:
      "Yes. On the Pro plan for Hosted, and on any plan with the template, where you also choose the hosting."
  },
  {
    question: "Is the site ready for AI agents?",
    answer:
      "Yes, with the template. Each site has `llms.txt`, `llms-full.txt`, a Markdown version of each page, and WebMCP tools for browser agents."
  },
  {
    question: "Can I add an API reference?",
    answer: "Yes, from an OpenAPI 3.0 or 3.1 spec."
  },
  {
    question: "Where can I host the template?",
    answer: "On any static host, or on Node.js, Vercel, Netlify, or Cloudflare."
  },
  {
    question: "Does it support versioned or translated docs?",
    answer:
      "Yes, with collections. Put each version or language in its own collection, and add them to the site's navigation."
  }
];
const publishOptions = [
  ["Start", "One click", "`npx andesine pages init`"],
  ["Runs on", "Our cloud", "Anywhere"],
  ["Your domain", "On Pro", "Yes"],
  ["Change", "Logo, colors, links", "Every page"]
];

const PagesOptions: Component = () => (
  <>
    <h2 id="pages-options-title">Two ways to go live.</h2>
    <p>Let us run it, or make it your own.</p>
    <div class="not-prose my-2 overflow-x-auto">
      <table class={clsx("w-full", tableClass)}>
        <thead>
          <tr>
            <th>Option</th>
            <th>Hosted</th>
            <th>Template</th>
          </tr>
        </thead>
        <tbody>
          <For each={publishOptions}>
            {([label, hosted, template]) => (
              <tr>
                <td class="font-medium text-base-700">{label}</td>
                <td>{hosted}</td>
                <td>{withCode(template)}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  </>
);
const PagesFeatures: Component = () => (
  <>
    <h2 id="pages-features-title">Everything readers need.</h2>
    <p>Without the extra work.</p>
    <Checklist
      items={[
        "Answers with sources, for readers and the AI tools they use.",
        "Your logo, colors, and links on every page.",
        "Your docs on your own domain."
      ]}
    />
  </>
);
const PagesReference: Component<PagesReferenceProps> = (props) => (
  <>
    <h2 id="pages-reference-title">API docs, side by side.</h2>
    <p>Your API reference lives right next to your guides.</p>
    <FramedScreenshot
      image={props.screenshot}
      label="API reference page on an Andesine Pages site"
    />
  </>
);

export { pagesFaq, PagesFeatures, PagesOptions, PagesReference };
