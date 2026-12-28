import { IconButton, Tooltip } from "@andesine/components";
import clsx from "clsx";
import { type Component, createEffect, createMemo, createSignal, For, Show } from "solid-js";
import type { EditorCommentProposal } from "#editor/client-types";
import {
  ErrorRow,
  getChangeIcon,
  getGroupTitle,
  groupChanges,
  GroupItem,
  GroupRows,
  GroupTitle,
  hasGroupRows,
  isSchemaRemoval
} from "./change-group";
import { SHADED_ROW_CLASS } from "./step-row";

interface ProposalChangesProps {
  proposal: EditorCommentProposal;
  canDecide: boolean;
  small?: boolean;
  dismissClass?: string;
  openItem?(id: string): void;
  apply(): Promise<unknown>;
  dismiss(): Promise<unknown>;
}

type ProposalAction = "apply" | "dismiss";

const STATE_LABELS: Partial<Record<EditorCommentProposal["state"], string>> = {
  applying: "Applying…",
  applied: "Applied",
  failed: "Failed",
  dismissed: "Dismissed"
};

const ProposalChanges: Component<ProposalChangesProps> = (props) => {
  const [running, setRunning] = createSignal<ProposalAction | null>(null);
  const groups = createMemo(() => groupChanges(props.proposal.changes));
  const singleGroup = () => (groups().length === 1 ? groups()[0] : undefined);
  /** Otherwise, people could apply a change or a warning they don't see. */
  const isOpenedFirst = () => {
    return (
      props.proposal.state === "open" && (!singleGroup() || Boolean(singleGroup()?.[0].detail))
    );
  };
  const [opened, setOpened] = createSignal(isOpenedFirst());
  const isSettled = () => ["applied", "failed", "dismissed"].includes(props.proposal.state);
  const error = () => {
    if (props.proposal.state !== "failed") return;

    return props.proposal.error ?? "The change failed";
  };
  const failedGroup = () => {
    return error() ? groups().find((group) => group.some(({ done }) => !done)) : undefined;
  };
  const action = () => {
    const change = singleGroup()?.[0];

    if (change?.tool !== "set_schema") return "Apply";

    return isSchemaRemoval(change) ? "Remove schema" : "Save & apply";
  };
  const hasRows = () => {
    const group = singleGroup();

    return !group || Boolean(error()) || hasGroupRows(group);
  };
  const title = () => {
    const group = singleGroup();

    return group ? getGroupTitle(group) : `${groups().length} changes`;
  };
  const headerIcon = () => {
    const group = singleGroup();

    return group ? getChangeIcon(group[0]) : "i-lucide:list-checks";
  };
  const run = async (name: ProposalAction) => {
    setRunning(name);

    try {
      await (name === "apply" ? props.apply() : props.dismiss());
    } finally {
      setRunning(null);
    }
  };

  createEffect(() => {
    if (error()) setOpened(true);
  });

  return (
    <div class="@container/proposal flex min-w-0 flex-col">
      <div
        title={title()}
        class={clsx(
          "relative flex min-w-0 items-center gap-1.5",
          props.small ? "min-h-7" : "min-h-8",
          hasRows() && SHADED_ROW_CLASS
        )}
      >
        <Show when={hasRows()}>
          <button
            type="button"
            class="absolute inset-0 media-mouse:cursor-pointer"
            aria-label="Changes"
            aria-expanded={opened()}
            onClick={() => setOpened(!opened())}
          />
        </Show>
        <div
          class={clsx(
            "pointer-events-none relative flex min-w-0 flex-1 items-center overflow-hidden gap-1.5 font-medium [&_button]:pointer-events-auto",
            props.small ? "text-sm leading-5" : "text-base leading-6",
            isSettled() && "text-base-400"
          )}
        >
          <div
            class={clsx(
              "flex w-5 shrink-0 items-center justify-center",
              props.small ? "h-5" : "h-6"
            )}
          >
            <div
              class={clsx(
                props.small ? "h-4 w-4" : "h-5 w-5",
                headerIcon(),
                !isSettled() && "bg-gradient-to-tr from-secondary via-primary to-secondary"
              )}
            />
          </div>
          <Show when={singleGroup()} fallback={<span class="min-w-0 truncate">{title()}</span>}>
            {(group) => <GroupTitle group={group()} openItem={props.openItem} />}
          </Show>
        </div>
        <div class="pointer-events-none relative ml-auto flex shrink-0 items-center gap-1.5 [&_button]:pointer-events-auto">
          <Show when={STATE_LABELS[props.proposal.state]}>
            {(label) => (
              <span
                class={clsx(
                  "hidden text-base-400 @[18rem]/proposal:inline",
                  props.small ? "text-xs" : "text-sm"
                )}
              >
                {label()}
              </span>
            )}
          </Show>
          <Show when={props.canDecide && props.proposal.state === "open"}>
            <Tooltip content="Dismiss" wrapperClass="shrink-0" fixed>
              <IconButton
                class={props.dismissClass}
                icon="i-lucide:x"
                iconProps={{ class: clsx(props.small && "h-4 w-4") }}
                size={props.small ? "xs" : "small"}
                variant="secondary"
                text="soft"
                aria-label="Dismiss"
                loading={running() === "dismiss"}
                disabled={running() !== null}
                onClick={() => run("dismiss")}
              />
            </Tooltip>
            <IconButton
              icon={headerIcon()}
              iconProps={{ class: clsx("opacity-70", props.small && "h-3.5 w-3.5") }}
              size={props.small ? "xs" : "small"}
              label={() => <span class="pl-1 pr-0.5">{action()}</span>}
              variant="primary"
              loading={running() === "apply"}
              disabled={running() !== null}
              onClick={() => run("apply")}
            />
          </Show>
          <Show when={hasRows()}>
            <div
              class={clsx(
                "shrink-0 text-base-400",
                props.small ? "h-3.5 w-3.5" : "h-4 w-4",
                opened() ? "i-lucide:chevron-down" : "i-lucide:chevron-right"
              )}
            />
          </Show>
        </div>
      </div>
      <Show when={hasRows() && opened()}>
        <ul class="flex min-w-0 flex-col" aria-label="Changes">
          <Show
            when={singleGroup()}
            fallback={
              <For each={groups()}>
                {(group) => (
                  <>
                    <GroupItem group={group} failed={Boolean(error())} openItem={props.openItem} />
                    <Show when={group === failedGroup() && error()}>
                      {(message) => <ErrorRow error={message()} />}
                    </Show>
                  </>
                )}
              </For>
            }
          >
            {(group) => (
              <Show
                when={group().length === 1 && error()}
                fallback={
                  <GroupRows
                    group={group()}
                    error={error()}
                    failed={Boolean(error())}
                    openItem={props.openItem}
                  />
                }
              >
                {(message) => <ErrorRow error={message()} />}
              </Show>
            )}
          </Show>
        </ul>
      </Show>
    </div>
  );
};

export { isSchemaRemoval, ProposalChanges };
