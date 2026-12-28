import clsx from "clsx";
import { type Component, createMemo, For, Match, Switch } from "solid-js";
import { MARK_CLASSES } from "#editor/ui/comments/comment-text";
import { MentionLabel } from "#editor/ui/people";
import { type PromptItem, type PromptItems, splitPrompt } from "./content";
import { ReferenceLabel } from "./reference-label";

interface PromptReferenceButtonProps {
  item: PromptItem;
  onClick(): void;
}
interface PromptTextProps {
  content: string;
  getItem: PromptItems["get"];
  open(href: string): void;
}

const PromptReferenceButton: Component<PromptReferenceButtonProps> = (props) => (
  <button
    type="button"
    class={clsx(
      MARK_CLASSES.mention,
      "group/mention text-left transition-colors media-mouse:cursor-pointer @hover:bg-base-950/5 dark:@hover:bg-base-950/10"
    )}
    onClick={() => props.onClick()}
  >
    <ReferenceLabel name={props.item.name ?? "Untitled"} icon={props.item.icon} />
  </button>
);
/** Renders elements, never HTML from the text. */
const PromptText: Component<PromptTextProps> = (props) => {
  const parts = createMemo(() => splitPrompt(props.content, props.getItem));

  return (
    <For each={parts()}>
      {(part) => (
        <Switch>
          <Match when={part.type === "text" && part}>{(text) => text().text}</Match>
          <Match when={part.type === "mention" && part}>
            {(mention) => (
              <span class={MARK_CLASSES.mention}>
                <MentionLabel name={mention().name.replace(/^@/, "")} />
              </span>
            )}
          </Match>
          <Match when={part.type === "reference" && part}>
            {(reference) => (
              <PromptReferenceButton
                item={{
                  icon: props.getItem(reference().href)!.icon,
                  name: props.getItem(reference().href)?.name ?? reference().name
                }}
                onClick={() => props.open(reference().href)}
              />
            )}
          </Match>
        </Switch>
      )}
    </For>
  );
};

export { PromptText };
