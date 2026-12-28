import clsx from "clsx";
import { batch, type Component, For, Show } from "solid-js";
import { MenuSection } from "#web/components/menu-section";
import { useAssistant } from "#web/context/assistant";
import { usePalette } from "#web/context/palette";
import { useWorkspace } from "#web/context/workspace";
import { CONNECT_AI_APP_URL } from "#web/lib/links";
import { type ChecklistStep, STEP_LABELS, TEMPLATE_TEXTS } from "#web/lib/onboarding";
import { useCreateCommands } from "../../search-dialog/commands/use-create-commands";
import { useOpenPage } from "../../search-dialog/commands/use-open-page";
import { HELP_ROW_CLASS } from ".";

interface OnboardingChecklistProps {
  openExplorer(): void;
  close?(): void;
}

const OnboardingChecklist: Component<OnboardingChecklistProps> = (props) => {
  const { checklist, offerStep, onboarding, request } = useAssistant();
  const palette = usePalette();
  const openPage = useOpenPage();
  const getCreateCommands = useCreateCommands();
  const { content, currentWorkspace } = useWorkspace();
  const getSteps = (optional: boolean) => {
    return checklist().filter((state) => state.optional === optional);
  };
  const requiredSteps = () => getSteps(false);
  const optionalSteps = () => getSteps(true);
  const sections = () => [
    {
      label: `Get started: ${requiredSteps().filter(({ done }) => done).length} of ${requiredSteps().length}`,
      steps: requiredSteps()
    },
    { label: "When you're ready", steps: optionalSteps() }
  ];
  const findCollectionID = (names: string[]) => {
    return names.reduce<string | null | undefined>((parentID, name) => {
      if (parentID === undefined) return undefined;

      return content.collections
        .getInParent({ parentID })
        .find((collection) => collection.name === name)?.id;
    }, null);
  };
  const openEntryIn = (collectionID?: string | null) => {
    const [entry] = collectionID ? content.entries.getInCollection({ collectionID }) : [];

    if (entry) openPage(entry.id);
    else props.openExplorer();
  };
  const openStartEntry = () => openEntryIn(currentWorkspace()?.exampleCollectionID);
  const openSchema = () => {
    const { schemaCollection } = TEMPLATE_TEXTS[onboarding()!.template];
    const collectionID = schemaCollection && findCollectionID([schemaCollection]);
    const schema = collectionID ? content.schemas.get(collectionID) : undefined;

    if (schema) {
      openPage(schema.id);

      return;
    }

    offerStep("edit_schema");
    props.openExplorer();
  };
  const actions: Record<ChecklistStep, () => void> = {
    write_line: openStartEntry,
    add_block: openStartEntry,
    ask_assistant: () => palette.open({ content: request() }),
    open_palette: () => palette.open(),
    new_entry: () => {
      getCreateCommands()
        .find(({ id }) => id === "new_entry")
        ?.run("");
    },
    edit_entry: () => props.openExplorer(),
    add_collection: () => props.openExplorer(),
    ask_content: () => palette.open({ content: "What does our content say about " }),
    edit_schema: openSchema,
    write_rule: () => props.openExplorer(),
    comment: openStartEntry,
    publish: () => {
      offerStep("publish");

      const isDocs = onboarding()?.template === "docs";

      openEntryIn(findCollectionID(isDocs ? ["Docs", "Getting started"] : ["Blog"]));
    },
    create_site: () => {
      offerStep("create_site");
      props.openExplorer();
    },
    create_api_key: () => openPage("settings/key?kind=secret"),
    connect_agent: () => window.open(CONNECT_AI_APP_URL, "_blank", "noreferrer")
  };

  return (
    <For each={sections()}>
      {(section) => (
        <Show when={section.steps.length}>
          <MenuSection label={section.label}>
            <For each={section.steps}>
              {({ step, done }) => (
                <button
                  type="button"
                  class={HELP_ROW_CLASS}
                  onClick={() => {
                    batch(() => {
                      props.close?.();
                      actions[step]();
                    });
                  }}
                >
                  <div class="flex h-6 w-6 items-center justify-center">
                    <div
                      class={clsx(
                        "h-5 w-5",
                        done
                          ? "i-lucide:circle-check text-base-300"
                          : "i-lucide:circle text-base-400"
                      )}
                    />
                  </div>
                  <span
                    class={clsx("min-w-0 flex-1 truncate", done && "text-base-400 line-through")}
                  >
                    {STEP_LABELS[step]}
                  </span>
                  <Show when={done}>
                    <span class="sr-only">Done</span>
                  </Show>
                </button>
              )}
            </For>
          </MenuSection>
        </Show>
      )}
    </For>
  );
};

export { OnboardingChecklist };
