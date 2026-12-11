import { BlockLink, Callout, Checklist, tableClass } from "../shared/content-blocks";
import { FramedScreenshot, type ScreenshotImage } from "../shared/screenshot";
import { links } from "../../links";
import { type Component, For } from "solid-js";
import clsx from "clsx";

interface EditorTeamProps {
  screenshot: ScreenshotImage;
}

const reviewers = [
  ["Members", "A workspace invite", "Write, comment, and suggest, by role"],
  ["Guests", "Pro, per collection", "Read, comment, or edit, by role"],
  ["Visitors", "A link or email for one entry", "Read or comment"]
];

const EditorWriting: Component = () => (
  <>
    <h2 id="editor-writing-title">Write without friction.</h2>
    <p>Everything you expect from a modern editor.</p>
    <Checklist
      items={[
        "Markdown shortcuts and a `/` menu for every block.",
        "Tables, code, images, callouts, tabs, and more.",
        "Link to other entries as you type."
      ]}
    />
    <Callout title="You're reading it.">
      Every block on this page is an editor block.{" "}
      <BlockLink href={links.demo}>Try them in a draft.</BlockLink>
    </Callout>
  </>
);
const EditorTeam: Component<EditorTeamProps> = (props) => (
  <>
    <h2 id="editor-team-title">Better together.</h2>
    <p>Your team and your agents, in one document.</p>
    <FramedScreenshot
      image={props.screenshot}
      label="A comment, a suggestion, and a teammate editing"
    />
    <Checklist
      items={[
        "See every change as it happens.",
        "Keep writing offline. Changes sync when you're back.",
        "Compare, restore, or publish any earlier version.",
        "Agents suggest edits for you to approve."
      ]}
    />
  </>
);
const EditorReview: Component = () => (
  <>
    <h2 id="editor-review-title">Review with anyone.</h2>
    <p>Comments, suggestions, and sharing.</p>
    <div class="not-prose my-2 overflow-x-auto">
      <table class={clsx("w-full", tableClass)}>
        <thead>
          <tr>
            <th>Who</th>
            <th>Gets in by</th>
            <th>Can</th>
          </tr>
        </thead>
        <tbody>
          <For each={reviewers}>
            {([who, access, can]) => (
              <tr>
                <td class="font-medium text-gray-700">{who}</td>
                <td>{access}</td>
                <td>{can}</td>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  </>
);

export { EditorReview, EditorTeam, EditorWriting };
