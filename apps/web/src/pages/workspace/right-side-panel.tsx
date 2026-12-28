import { IconButton, Skeleton, Tooltip } from "@andesine/components";
import { PANEL_TITLE_ROW_CLASS, PanelLayout } from "@andesine/components/fragments";
import clsx from "clsx";
import { useLocation, useParams, useSearchParams } from "@solidjs/router";
import { type Component, createEffect, createMemo, For, type JSX, Show, Suspense } from "solid-js";
import { Dynamic } from "solid-js/web";
import { useLayout } from "#web/context/layout";
import { useWorkspace } from "#web/context/workspace";
import { VersionHistoryPanel } from "./version-history-panel";
import { VersionHistorySkeleton } from "./version-history/skeleton";
import { SchemaVersionHistoryPanel } from "./schema/version-history-panel";
import { PublishingPanel, PublishingPanelFallback } from "./publishing";
import { usePublishing } from "#web/context/publishing";
import { RIGHT_SIDE_PANEL_PARAM } from "./panel-navigation";
import { COMMENTS_PANEL_ID } from "./comments/context";
import { CommentsPanel } from "./comments/panel";
import { CommentsPanelFallback } from "./comments/skeleton";
import { usePanelContext, usePublishingResolved } from "./use-panel-context";
import { ExtensionIconScope, ExtensionPanelView } from "#web/components/extensions/panel-view";
import {
  extensionsLoading,
  getExtensionPanels,
  runningExtensions,
  type RunningExtensionPanel
} from "#web/lib/extensions";

interface RightSidePanelOption {
  id: string;
  label: string;
  icon: string;
  /** The extension whose manifest icon CSS styles `icon`. */
  extension?: string;
  component: Component<{ opened?: boolean }>;
  fallback: Component;
  available(): boolean;
}
interface RightSidePanelIconProps {
  option: RightSidePanelOption;
  children: JSX.Element;
}

const DEFAULT_RIGHT_SIDE_PANEL_WIDTH = 248;
const PUBLISHING_PANEL_ID = "publishing";
// The built-in versions panels are the default, so they have no search parameter.
const DEFAULT_PANEL_IDS = ["versions", "schema-versions"];
const extensionOptions = new WeakMap<RunningExtensionPanel, RightSidePanelOption>();

const getPanelParam = ({ id }: RightSidePanelOption): string | undefined => {
  return DEFAULT_PANEL_IDS.includes(id) ? undefined : id;
};
const VersionHistoryPanelFallback: Component = () => {
  return (
    <PanelLayout title="Versions" class="flex-1">
      <VersionHistorySkeleton />
    </PanelLayout>
  );
};

/** Whether the route has no right panel: settings, or a collection's access page. */
const useRightSidePanelHidden = () => {
  const location = useLocation();
  const params = useParams<{ workspaceID?: string }>();

  return () => location.pathname.startsWith(`/${params.workspaceID || ""}/settings`);
};
/** Whether the panels may still change, e.g. while the publishing state and extensions load. */
const useRightSidePanelLoading = () => {
  const { content } = useWorkspace();
  const publishingAvailabilityResolved = usePublishingResolved();

  return () => {
    // Offline, extensions don't load and no panels show.
    if (content.offline()) return false;

    const isStarting = runningExtensions().some((extension) => extension.status() === "starting");

    return !publishingAvailabilityResolved() || extensionsLoading() || isStarting;
  };
};
const useRightSidePanelOptions = () => {
  const params = useParams<{ slug?: string; extensionID?: string; pageID?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { content, currentWorkspace } = useWorkspace();
  const publishing = usePublishing();
  const panelContext = usePanelContext();
  const entry = createMemo(() => content.entries.get({ entryID: params.slug || "" }));
  const deletedEntry = createMemo(() => {
    return entry() ? undefined : publishing.getDeletedEntry(params.slug || "");
  });
  const schema = createMemo(() => {
    return content.schemasCollection().findOne({ id: params.slug || "" });
  });
  const publishingAvailable = createMemo(() => {
    const currentEntry = entry();
    const currentDeletedEntry = deletedEntry();
    const status = currentEntry ? content.getEntryPublishingStatus(currentEntry.id) : null;
    const publishedRoot = publishing.getPublishedEntryRoot(params.slug || "");
    // Collection and schema pages and collection-bound extension pages show their collection's.
    const collectionID = currentEntry || currentDeletedEntry ? null : panelContext().collectionID;
    const publishingCollectionID = collectionID && content.getPublishingCollectionID(collectionID);

    return Boolean(
      currentWorkspace() &&
      !currentWorkspace()!.guest &&
      (currentDeletedEntry ||
        publishedRoot ||
        (currentEntry &&
          status &&
          status !== "outside" &&
          content.canEntry(currentEntry.collectionID || null, "publishing:read")) ||
        (publishingCollectionID && content.canEntry(publishingCollectionID, "publishing:read")))
    );
  });
  const publishingAvailabilityResolved = usePublishingResolved();
  // Extensions get only context IDs: the panel's entry and collection.
  const context = createMemo((): Record<string, string> => {
    const { entryID, collectionID } = panelContext();
    // The nearest collection with publishing on, e.g. a docs site's root for a nested entry.
    const publishingCollectionID = collectionID && content.getPublishingCollectionID(collectionID);

    return {
      ...(entryID && { entryID }),
      ...(collectionID && { collectionID }),
      ...(publishingCollectionID && { publishingCollectionID })
    };
  });
  const getPanelContext = (item: RunningExtensionPanel): Record<string, string> => {
    const isOwnPage = params.pageID && params.extensionID === item.extension.extensionID;
    // The open page of the panel's extension, e.g. to mark it in the panel's navigation.
    const page: Record<string, string> = isOwnPage ? { pageID: params.pageID! } : {};

    if (item.panel.side !== "right" || item.panel.context === "workspace") return page;

    // Collection panels also get the open entry, e.g. to link its page.
    return item.panel.context === "entry" || context().collectionID
      ? { ...context(), ...page }
      : {};
  };
  const isPanelAvailable = (item: RunningExtensionPanel): boolean => {
    const context = getPanelContext(item);

    if (item.panel.side !== "right" || item.panel.context === "workspace") return true;
    // Its `publishingCollectionID` is known only then; the panel's loading state shows meanwhile.
    if (!publishingAvailabilityResolved()) return false;

    return Boolean(item.panel.context === "entry" ? context.entryID : context.collectionID);
  };
  const getExtensionOption = (item: RunningExtensionPanel): RightSidePanelOption => {
    const option = extensionOptions.get(item) ?? {
      id: item.id,
      label: item.panel.name,
      icon: item.panel.icon,
      extension: item.extension.name,
      component: () => <ExtensionPanelView item={item} context={getPanelContext(item)} />,
      fallback: () => null,
      available: () => isPanelAvailable(item)
    };

    extensionOptions.set(item, option);

    return option;
  };
  const options: RightSidePanelOption[] = [
    {
      id: "versions",
      label: "Versions",
      icon: "i-lucide:history",
      component: VersionHistoryPanel,
      fallback: VersionHistoryPanelFallback,
      available: () => {
        const currentEntry = entry();

        return Boolean(
          (currentEntry || deletedEntry()?.canReadVersions) &&
          currentWorkspace() &&
          (!currentEntry || content.canEntry(currentEntry.collectionID || null, "version:read"))
        );
      }
    },
    {
      id: "schema-versions",
      label: "Versions",
      icon: "i-lucide:history",
      component: SchemaVersionHistoryPanel,
      fallback: VersionHistoryPanelFallback,
      available: () => {
        const currentSchema = schema();

        return Boolean(
          currentSchema &&
          currentWorkspace() &&
          content.canCollection(currentSchema.collectionID, "collection:read")
        );
      }
    },
    {
      id: COMMENTS_PANEL_ID,
      label: "Comments",
      icon: "i-tabler:message",
      component: CommentsPanel,
      fallback: CommentsPanelFallback,
      // Previews show other content than the comments are on.
      available: () => {
        const isPreview = Boolean(
          searchParams.version || searchParams.compare || searchParams.snapshotID
        );

        return Boolean(entry() && currentWorkspace() && !isPreview);
      }
    },
    {
      id: PUBLISHING_PANEL_ID,
      label: "Publishing",
      icon: "i-lucide:radio",
      component: PublishingPanel,
      fallback: PublishingPanelFallback,
      available: publishingAvailable
    }
  ];

  createEffect(() => {
    if (searchParams[RIGHT_SIDE_PANEL_PARAM] !== PUBLISHING_PANEL_ID) return;
    if (!publishingAvailabilityResolved() || publishingAvailable()) return;

    setSearchParams({ [RIGHT_SIDE_PANEL_PARAM]: undefined }, { replace: true });
  });

  return createMemo(() => {
    const extensions = getExtensionPanels("right").map(getExtensionOption);

    return content.offline()
      ? []
      : [...options, ...extensions].filter((option) => option.available());
  });
};

// Extension icons come from their manifest icon CSS, which applies only inside the scope.
const RightSidePanelIcon: Component<RightSidePanelIconProps> = (props) => (
  <Show when={props.option.extension} fallback={props.children}>
    {(extension) => (
      <ExtensionIconScope extension={extension()}>{props.children}</ExtensionIconScope>
    )}
  </Show>
);
const RightSidePanel: Component = () => {
  const { layout } = useLayout();
  const { content } = useWorkspace();
  const [searchParams, setSearchParams] = useSearchParams();
  const options = useRightSidePanelOptions();
  const loading = useRightSidePanelLoading();
  // Latched, so the options show together on load, not one by one, and later loads don't hide them.
  const optionsReady = createMemo((ready) => ready || !loading(), false);
  const selectedOption = createMemo(() => {
    const requested = searchParams[RIGHT_SIDE_PANEL_PARAM];
    const requestedOptionID = typeof requested === "string" && requested ? requested : "versions";
    const option = options().find((item) => item.id === requestedOptionID);
    // A requested panel shows once its extension starts or permissions load, not another meanwhile.
    const isWaiting = (loading() && requested) || content.accessLoading();

    return option || (isWaiting ? undefined : options()[0]);
  });
  const selectOption = (option: RightSidePanelOption) => {
    setSearchParams({ [RIGHT_SIDE_PANEL_PARAM]: getPanelParam(option) });
  };

  return (
    <div class="flex min-h-0 w-full flex-1 flex-col">
      <div class="flex w-full gap-1 px-1 md:pr-2">
        <Show when={!optionsReady() && layout.rightSidePanelWidth > 0}>
          <Skeleton class={["h-7 w-7 rounded-lg", "h-7 w-7 rounded-lg", "h-7 w-7 rounded-lg"]} />
        </Show>
        <For each={optionsReady() ? options() : []}>
          {(option) => {
            const selected = () => selectedOption()?.id === option.id;

            return (
              <Tooltip content={option.label} placement="bottom" fixed>
                <div class="relative flex items-center justify-center">
                  <Show when={selected()}>
                    <div class="absolute left-0 top-0 h-full w-full rounded-lg bg-gradient-to-tr opacity-10 dark:opacity-20" />
                  </Show>
                  <RightSidePanelIcon option={option}>
                    <IconButton
                      // The selected option shows a gradient icon on its highlight.
                      variant={selected() ? "link" : "ghost"}
                      hover={!selected()}
                      // The ghost hover matches the side panel's gray.
                      class="@hover:bg-base-200 focus-visible:bg-base-200"
                      iconProps={{ class: "h-5 w-5" }}
                      icon={option.icon}
                      onClick={() => selectOption(option)}
                      aria-label={option.label}
                      aria-pressed={selected()}
                    />
                  </RightSidePanelIcon>
                </div>
              </Tooltip>
            );
          }}
        </For>
      </div>
      <div class="relative flex min-h-0 w-full flex-1">
        <Show
          when={layout.rightSidePanelWidth > 0 && selectedOption()}
          fallback={
            <Show when={layout.rightSidePanelWidth > 0}>
              {/* While panels load, only the shared title row shows; each panel has its own body. */}
              <Show
                when={!loading()}
                fallback={
                  <div class={clsx(PANEL_TITLE_ROW_CLASS, "w-full px-1 md:pr-2")}>
                    <Skeleton class="h-7 w-36 rounded-lg" />
                  </div>
                }
              >
                <VersionHistoryPanelFallback />
              </Show>
            </Show>
          }
          keyed
        >
          {(option) => (
            <Suspense fallback={<Dynamic component={option.fallback} />}>
              <Dynamic component={option.component} />
            </Suspense>
          )}
        </Show>
      </div>
    </div>
  );
};

const RightSidePanelToggle: Component = () => {
  const { layout, setLayout } = useLayout();
  const options = useRightSidePanelOptions();
  const loading = useRightSidePanelLoading();
  const hidden = useRightSidePanelHidden();
  const opened = () => layout.rightSidePanelWidth > 0;

  return (
    <Show when={!hidden() && (options().length > 0 || (opened() && loading()))}>
      <Tooltip
        content={opened() ? "Close side panel" : "Open side panel"}
        placement="bottom"
        wrapperClass="hidden md:flex"
        fixed
      >
        <IconButton
          icon={opened() ? "i-lucide:panel-right-close" : "i-lucide:panel-right-open"}
          variant="ghost"
          onClick={() => {
            setLayout("rightSidePanelWidth", opened() ? 0 : DEFAULT_RIGHT_SIDE_PANEL_WIDTH);
          }}
          aria-label={opened() ? "Close side panel" : "Open side panel"}
          aria-expanded={opened()}
        />
      </Tooltip>
    </Show>
  );
};

export {
  DEFAULT_RIGHT_SIDE_PANEL_WIDTH,
  getPanelParam,
  RightSidePanel,
  RightSidePanelIcon,
  RightSidePanelToggle,
  useRightSidePanelHidden,
  useRightSidePanelLoading,
  useRightSidePanelOptions
};
