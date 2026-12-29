import { Tooltip } from "@andesine/components";
import clsx from "clsx";
import { type Component, createSignal, For, Show } from "solid-js";
import type { EditorProposalChange, EditorProposalField } from "#editor/client-types";
import { LABEL_ICON_CLASS, MENTION_ICON_CLASS } from "#editor/ui/people";
import { propertyTypeDetails } from "#editor/ui/views/property-view/property-types";
import { StepRow } from "./step-row";

interface TypeDetails {
  icon: string;
  label: string;
}
interface FieldMarkDetails extends TypeDetails {
  class: string;
}
interface ChangeReference {
  id?: string;
  name: string;
  icon: string;
}
interface ReferenceProps {
  item: ChangeReference;
  openItem?(id: string): void;
}
interface GroupProps {
  group: EditorProposalChange[];
  openItem?(id: string): void;
}
interface FieldRowProps {
  field: EditorProposalField;
}
interface DetailRowProps {
  detail: string;
}
interface ChangeRowsProps {
  change: EditorProposalChange;
}
interface ErrorRowProps {
  error: string;
}
interface GroupRowsProps extends GroupProps {
  error?: string;
  failed: boolean;
}
interface GroupItemProps extends GroupProps {
  failed: boolean;
}

type ChangeTarget = NonNullable<EditorProposalChange["item"]>;

const BADGE_CLASS =
  "isolate flex h-[calc(1lh+0.25rem)] min-w-[calc(1lh+0.25rem)] shrink-[999] flex-wrap content-start gap-y-1.5 overflow-hidden rounded-md py-0.5 font-medium leading-[1.15625] text-base-700";
const BADGE_BACKGROUND_CLASS =
  "absolute -z-1 rounded-md bg-base-950/2.5 transition-colors dark:bg-base-950/5 group-hover/mention:bg-base-950/5 dark:group-hover/mention:bg-base-950/10";
const TOOL_ICONS: Record<string, string> = {
  set_schema: "i-tabler:pyramid",
  move: "i-lucide:folder-input",
  delete: "i-lucide:trash-2",
  publish: "i-lucide:globe",
  unpublish: "i-lucide:globe-lock",
  discard_changes: "i-lucide:undo-2",
  share_entry: "i-lucide:share-2",
  remove_share: "i-lucide:link-2-off",
  delete_comment: "i-lucide:trash-2",
  revert_version: "i-lucide:history"
};
/** Like the version diff's marks, whose styles load only with the editor. */
const FIELD_MARKS: Partial<Record<EditorProposalField["state"], FieldMarkDetails>> = {
  added: {
    icon: "i-lucide:plus",
    label: "Added",
    class: "bg-green-500/10 dark:bg-green-500/20 text-green-500"
  },
  changed: {
    icon: "i-lucide:circle",
    label: "Modified",
    class: "bg-blue-500/10 dark:bg-blue-500/20 text-blue-500"
  },
  removed: {
    icon: "i-lucide:minus",
    label: "Removed",
    class: "bg-red-500/10 dark:bg-red-500/20 text-red-500"
  }
};
const TYPE_DETAILS: Record<string, TypeDetails> = {
  ...propertyTypeDetails,
  fragment: { icon: "i-lucide:letter-text", label: "Fragment" }
};

const isSchemaRemoval = ({ fields }: EditorProposalChange): boolean => {
  return Boolean(fields?.length) && fields!.every(({ state }) => state === "removed");
};
const hasDetails = (change: EditorProposalChange): boolean => {
  return !isSchemaRemoval(change) && Boolean(change.fields?.length || change.detail);
};
const getChangeIcon = (change: EditorProposalChange): string => {
  if (isSchemaRemoval(change)) return "i-tabler:pyramid-off";

  return TOOL_ICONS[change.tool] ?? "i-lucide:pencil";
};
const toReference = ({ id, path }: ChangeTarget): ChangeReference => ({
  id,
  name: path.split("/").pop() || "Untitled",
  icon: id.startsWith("ent_") ? "i-lucide:file" : "i-lucide:folder"
});
const isEntry = ({ item }: EditorProposalChange): boolean => Boolean(item?.id.startsWith("ent_"));
const getGroupKey = ({ tool, title, item, detail, fields }: EditorProposalChange) => {
  return item && !fields ? JSON.stringify([tool, title.replace(item.path, ""), detail]) : null;
};
const groupChanges = (changes: EditorProposalChange[]): Array<EditorProposalChange[]> => {
  const groups: Array<EditorProposalChange[]> = [];

  for (const change of changes) {
    const group = groups.at(-1);
    const key = getGroupKey(change);
    const isSameChange = group && key && key === getGroupKey(group[0]);

    if (isSameChange) group.push(change);
    else groups.push([change]);
  }

  return groups;
};
const getItemCount = (group: EditorProposalChange[]): string => {
  if (group.every(isEntry)) return `${group.length} entries`;

  return `${group.length} ${group.some(isEntry) ? "items" : "collections"}`;
};
const getTitleParts = (group: EditorProposalChange[]): Array<string | ChangeReference> => {
  const [{ title, item, destination }] = group;
  const isSeveral = group.length > 1;
  const parts: Array<string | ChangeReference> = [];

  let rest = title;

  for (const reference of [item, destination]) {
    const start = reference ? rest.indexOf(reference.path) : -1;

    if (!reference || start < 0) continue;

    parts.push(
      rest.slice(0, start),
      isSeveral && reference === item
        ? {
            name: getItemCount(group),
            icon: group.some(isEntry) ? "i-lucide:files" : "i-lucide:folders"
          }
        : toReference(reference)
    );
    rest = rest.slice(start + reference.path.length);
  }

  return [...parts, isSeveral ? rest.replace("everything in it", "everything in them") : rest];
};
const getGroupTitle = (group: EditorProposalChange[]): string => {
  if (group.length === 1) return group[0].title;

  return getTitleParts(group)
    .map((part) => (typeof part === "string" ? part : part.name))
    .join("");
};
const hasGroupRows = (group: EditorProposalChange[]): boolean => {
  return group.length > 1 || hasDetails(group[0]);
};
const Reference: Component<ReferenceProps> = (props) => {
  const label = () => (
    <>
      <span class={clsx(LABEL_ICON_CLASS, "shrink-0")}>
        <span class={clsx(MENTION_ICON_CLASS, props.item.icon)} />
      </span>
      {/* Without space for its start, the name wraps out of view. */}
      <span class="relative min-w-7 flex-1 basis-0">
        <span
          class={clsx(BADGE_BACKGROUND_CLASS, "-inset-y-0.5 left-[calc(-1lh-0.25rem)] right-0")}
        />
        {/* A line above the name, so it shows only when the name wraps. */}
        <span
          class={clsx(
            BADGE_BACKGROUND_CLASS,
            "left-0 top-[calc(-1lh-0.5rem)] h-[calc(1lh+0.25rem)] w-[calc(1lh+0.25rem)]"
          )}
        />
        <span class="block truncate pr-1">{props.item.name}</span>
      </span>
    </>
  );

  return (
    <Show
      when={props.item.id && props.openItem}
      fallback={
        <span class={BADGE_CLASS} title={props.item.name}>
          {label()}
        </span>
      }
    >
      <button
        type="button"
        class={clsx(BADGE_CLASS, "group/mention text-left media-mouse:cursor-pointer")}
        title={props.item.name}
        onClick={() => props.openItem?.(props.item.id!)}
      >
        {label()}
      </button>
    </Show>
  );
};
const GroupTitle: Component<GroupProps> = (props) => {
  const parts = () => getTitleParts(props.group);

  return (
    <span class="flex min-w-0 items-center">
      <For each={parts()}>
        {(part, index) => {
          if (typeof part !== "string") return <Reference item={part} openItem={props.openItem} />;

          const isLast = () => index() === parts().length - 1;

          return (
            <span
              class={clsx(
                "whitespace-pre",
                isLast() ? "min-w-0 overflow-hidden text-ellipsis" : "shrink-0"
              )}
            >
              {part}
            </span>
          );
        }}
      </For>
    </span>
  );
};
const FieldRow: Component<FieldRowProps> = (props) => {
  const type = () => TYPE_DETAILS[props.field.type] ?? TYPE_DETAILS.text;

  return (
    <StepRow icon={<div class={clsx("h-4 w-4 text-base-400", type().icon)} />}>
      <div class="flex min-w-0 flex-1 flex-col py-1 leading-5 text-base-400">
        <div class="flex min-w-0 items-center gap-1.5">
          <span
            class={clsx(
              "min-w-0 truncate font-medium",
              props.field.state === "removed" ? "line-through" : "text-base-700"
            )}
            title={props.field.name}
          >
            {props.field.name}
          </span>
          <Show when={!props.field.optional && props.field.state !== "removed"}>
            <span class="-ml-1 mb-1 shrink-0 font-mono text-xs text-red-500" aria-label="Required">
              *
            </span>
          </Show>
          <span class="shrink-0 font-mono text-xs">{type().label}</span>
          <Show when={FIELD_MARKS[props.field.state]}>
            {(mark) => (
              <Tooltip content={mark().label} wrapperClass="shrink-0" fixed>
                <span
                  role="img"
                  class={clsx("flex h-5 w-5 items-center justify-center rounded-md", mark().class)}
                  aria-label={mark().label}
                >
                  <span class={clsx("h-3.5 w-3.5", mark().icon)} />
                </span>
              </Tooltip>
            )}
          </Show>
        </div>
        <Show when={props.field.note}>
          {(note) => <p class="break-words pt-1">{note().replaceAll("\n", ". ")}</p>}
        </Show>
      </div>
    </StepRow>
  );
};
const DetailRow: Component<DetailRowProps> = (props) => (
  <StepRow icon={<div class="i-lucide:info h-4 w-4 text-base-400" />}>
    <p class="min-w-0 whitespace-pre-wrap break-words py-1 leading-5 text-base-400">
      {props.detail}
    </p>
  </StepRow>
);
const ChangeRows: Component<ChangeRowsProps> = (props) => {
  const [allShown, setAllShown] = createSignal(false);
  const fields = () => props.change.fields ?? [];
  const changedFields = () => fields().filter(({ state }) => state !== "kept");
  const keptFields = () => fields().filter(({ state }) => state === "kept");

  return (
    <>
      <For each={changedFields()}>{(field) => <FieldRow field={field} />}</For>
      <Show when={allShown()}>
        <For each={keptFields()}>{(field) => <FieldRow field={field} />}</For>
      </Show>
      <Show when={!allShown() && keptFields().length > 0}>
        <StepRow icon={<div class="i-lucide:ellipsis h-4 w-4 text-base-400" />} shaded>
          <button
            type="button"
            class="min-h-7 min-w-0 flex-1 text-left text-base-400 media-mouse:cursor-pointer"
            onClick={() => setAllShown(true)}
          >
            {keptFields().length === 1
              ? "1 field stays the same"
              : `${keptFields().length} fields stay the same`}
          </button>
        </StepRow>
      </Show>
      <Show when={props.change.detail}>{(detail) => <DetailRow detail={detail()} />}</Show>
    </>
  );
};
const ErrorRow: Component<ErrorRowProps> = (props) => (
  <StepRow icon={<div class="i-lucide:circle-alert h-4 w-4 text-red-500" />}>
    <p role="alert" class="min-w-0 break-words py-1 leading-5 text-base-700">
      {props.error}
    </p>
  </StepRow>
);
const GroupRows: Component<GroupRowsProps> = (props) => {
  const failedChange = () => props.group.find(({ done }) => !done);

  return (
    <Show when={props.group.length > 1} fallback={<ChangeRows change={props.group[0]} />}>
      <For each={props.group}>
        {(change) => (
          <>
            <StepRow
              icon={
                <div
                  class={clsx(
                    "h-4 w-4 text-base-400",
                    change.done ? "i-lucide:circle-check" : getChangeIcon(change)
                  )}
                />
              }
            >
              <span
                class={clsx("flex min-w-0 leading-5", props.failed && !change.done && "opacity-50")}
                title={change.item!.path}
              >
                <Reference item={toReference(change.item!)} openItem={props.openItem} />
              </span>
            </StepRow>
            <Show when={change === failedChange() && props.error}>
              {(error) => <ErrorRow error={error()} />}
            </Show>
          </>
        )}
      </For>
      <Show when={props.group[0].detail}>{(detail) => <DetailRow detail={detail()} />}</Show>
    </Show>
  );
};
const GroupItem: Component<GroupItemProps> = (props) => {
  const [opened, setOpened] = createSignal(Boolean(props.group[0].detail));
  const title = () => getGroupTitle(props.group);
  const hasRows = () => hasGroupRows(props.group);
  const isDone = () => props.group.every(({ done }) => done);

  return (
    <StepRow
      shaded={hasRows()}
      icon={
        <div
          class={clsx(
            "h-4 w-4 text-base-400",
            isDone() ? "i-lucide:circle-check" : getChangeIcon(props.group[0])
          )}
        />
      }
      nested={
        <Show when={hasRows() && opened()}>
          <ul class="flex min-w-0 flex-col pl-6.5" aria-label="Details">
            <GroupRows group={props.group} failed={props.failed} openItem={props.openItem} />
          </ul>
        </Show>
      }
    >
      <Show when={hasRows()}>
        <button
          type="button"
          class="absolute inset-x-0 top-0 h-7 media-mouse:cursor-pointer"
          title={title()}
          aria-label="Details"
          aria-expanded={opened()}
          onClick={() => setOpened(!opened())}
        />
      </Show>
      <span
        class={clsx(
          "relative min-w-0 flex-1 font-medium leading-5 [&_button]:pointer-events-auto",
          hasRows() && "pointer-events-none",
          props.failed && !isDone() && "text-base-400"
        )}
        title={title()}
      >
        <GroupTitle group={props.group} openItem={props.openItem} />
      </span>
      <Show when={hasRows()}>
        <div
          class={clsx(
            "pointer-events-none relative h-4 w-4 shrink-0 text-base-400",
            opened() ? "i-lucide:chevron-down" : "i-lucide:chevron-right"
          )}
        />
      </Show>
    </StepRow>
  );
};

export {
  ErrorRow,
  getChangeIcon,
  getGroupTitle,
  groupChanges,
  GroupItem,
  GroupRows,
  GroupTitle,
  hasGroupRows,
  isSchemaRemoval
};
