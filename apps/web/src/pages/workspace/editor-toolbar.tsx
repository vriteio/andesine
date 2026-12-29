import { createAsync, useParams, useSearchParams } from "@solidjs/router";
import { type Component, createMemo, createSignal, Index, Show, Suspense } from "solid-js";
import { Dynamic } from "solid-js/web";
import { useWorkspace } from "#web/context/workspace";
import { useRouteData } from "#web/lib/navigation";
import { Button, IconButton, Skeleton, Tooltip } from "@andesine/components";
import { isOpenSuggestion } from "@andesine/editor";
import { MobileRightSidePanelMenu } from "./mobile-right-side-panel-menu";
import { RightSidePanelToggle, useRightSidePanelOptions } from "./right-side-panel";
import {
  createPublishedVersionDetailsResponse,
  createSchemaVersionDetailsResponse,
  createVersionDetailsResponse,
  trashEntryQuery
} from "#web/lib/data";
import { TrashEntryActions } from "./entry/trash-entry-actions";
import { TimeAgo } from "#web/components/time-ago";
import { PublishingMenu } from "./publishing-menu";
import { EditingModeMenu } from "./editing-mode-menu";
import { ShareButton } from "./share-dialog";
import { SchemaApplication } from "./schema-application";
import clsx from "clsx";
import { usePublishing } from "#web/context/publishing";
import {
  Breadcrumb,
  CollectionBreadcrumb,
  EntryBreadcrumb,
  ParentCollections,
  WorkspaceBreadcrumb
} from "./content-breadcrumbs";
import { BreadcrumbSeparator } from "./breadcrumbs";
import { useComments } from "./comments/context";

interface ToolbarItem {
  label: string;
  path?: string;
  id?: string;
}

const EditorToolbar: Component = () => {
  const params = useParams<{ slug?: string; workspaceID?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { content } = useWorkspace();
  const publishing = usePublishing();
  const comments = useComments();
  const routeData = useRouteData();
  const [publishingShown, setPublishingShown] = createSignal(false);
  const versionID = () => (typeof searchParams.version === "string" ? searchParams.version : "");
  const snapshotID = () => {
    return typeof searchParams.snapshotID === "string" ? searchParams.snapshotID : "";
  };
  const trashView = () => Boolean(searchParams.trash);
  // Read-only views have no editing, publishing or sharing.
  const readOnlyView = () => Boolean(versionID() || trashView());
  const comparing = () => Boolean(searchParams.compare);
  const inlineComparison = () => searchParams.compareView === "inline";
  const comparisonLayoutLabel = () => (inlineComparison() ? "Show side by side" : "Show inline");
  const versionResponse = createVersionDetailsResponse(() => {
    return params.slug?.startsWith("ent_") && !snapshotID() ? versionID() : "";
  });
  const publishedVersionResponse = createPublishedVersionDetailsResponse(
    () => (params.slug?.startsWith("ent_") && snapshotID() ? params.slug : ""),
    snapshotID
  );
  const schemaVersionResponse = createSchemaVersionDetailsResponse(() => {
    return params.slug?.startsWith("sch_") ? versionID() : "";
  });
  const version = () => {
    return snapshotID() ? publishedVersionResponse()?.result : versionResponse()?.result;
  };
  const schemaVersion = () => schemaVersionResponse()?.result;
  const trashEntryResponse = createAsync(async () => {
    return trashView() && params.slug ? trashEntryQuery(params.slug) : undefined;
  });
  const trashEntry = () => {
    const result = trashEntryResponse.latest?.result;

    return result?.id === params.slug ? result : undefined;
  };
  const collection = createMemo(() => {
    if (!params.slug?.startsWith("coll_") || routeData()) return null;

    return content.collections.get({ collectionID: params.slug });
  });
  const entry = createMemo(() => {
    if (!params.slug?.startsWith("ent_") || routeData()) return null;

    return content.entriesCollection().findOne({ id: params.slug });
  });
  const canSuggest = () => {
    return Boolean(entry()) && content.canEntry(entry()?.collectionID ?? null, "comment:create");
  };
  const canUpdate = () => content.canEntry(entry()?.collectionID ?? null, "entry:update");
  const canShare = () => {
    return Boolean(entry()) && content.canEntry(entry()?.collectionID ?? null, "entry:share");
  };
  const suggesting = () => comments.suggesting() ?? !canUpdate();
  const hasSuggestions = () => (comments.comments()?.threads ?? []).some(isOpenSuggestion);
  const deletedEntry = createMemo(() => {
    if (!params.slug?.startsWith("ent_") || routeData()) return null;

    return publishing.getDeletedEntry(params.slug);
  });
  const schema = createMemo(() => {
    if (!params.slug?.startsWith("sch_") || routeData()) return null;

    return content.schemasCollection().findOne({ id: params.slug });
  });
  const schemaCollection = createMemo(() => {
    const collectionID = schema()?.collectionID;

    return collectionID ? content.collections.get({ collectionID }) : null;
  });
  const rightSidePanelOptions = useRightSidePanelOptions();
  // No document is open, or it wasn't found; those views show their own message.
  const documentMissing = () => {
    if (routeData() || readOnlyView()) return false;
    if (!params.slug) return true;

    const documentSlug = params.slug.startsWith("ent_") || params.slug.startsWith("sch_");
    const documentFound = Boolean(entry() || deletedEntry() || schema());

    return documentSlug && !documentFound && !content.loading();
  };
  const isContentTitleLoading = () => {
    return Boolean(
      params.slug && !routeData() && !collection() && !entry() && !schema() && content.loading()
    );
  };
  const parentCollections = createMemo(() => {
    if (routeData() || trashView()) return [];

    const parentID =
      collection()?.ancestors.at(-1) ?? entry()?.collectionID ?? schema()?.collectionID;
    const parent = parentID ? content.collections.get({ collectionID: parentID }) : undefined;

    if (!parent) return [];

    return [...parent.ancestors, parent.id].flatMap((collectionID) => {
      return content.collections.get({ collectionID }) ?? [];
    });
  });
  const items = createMemo((): ToolbarItem[] => {
    const data = routeData();

    if (data) {
      return data.breadcrumbs;
    }

    if (!params.slug) return [];
    if (trashView()) return trashEntry() ? [{ label: trashEntry()!.name }] : [];

    const currentCollection = collection();
    const currentEntry = entry();
    const currentDeletedEntry = deletedEntry();

    if (currentCollection) return [{ label: currentCollection.name, id: currentCollection.id }];
    if (currentEntry) return [{ label: currentEntry.name, id: currentEntry.id }];
    if (currentDeletedEntry) return [{ label: currentDeletedEntry.name }];
    if (schema()) return [{ label: "Schema" }];
    if (content.loading()) return [];

    return [
      {
        label: params.slug.startsWith("coll_")
          ? "Collection not found"
          : params.slug.startsWith("sch_")
            ? "Schema not found"
            : "Entry not found"
      }
    ];
  });
  const returnToCurrent = () => {
    setSearchParams({
      version: undefined,
      snapshotID: undefined,
      compare: undefined,
      compareView: undefined
    });
  };

  return (
    <Show when={!documentMissing() || rightSidePanelOptions().length > 0}>
      <div class="relative z-20 h-11 w-full shrink-0 items-center justify-center gap-1 p-2 flex">
        <Show when={items().length > 0 || isContentTitleLoading()}>
          <span class="@container/breadcrumbs flex-1 inline-flex items-center justify-center text-base font-medium leading-[1] bg-base-50/2.5 backdrop-blur-sm rounded-lg overflow-hidden mr-4">
            <WorkspaceBreadcrumb />
            <Show when={parentCollections().length > 0}>
              <ParentCollections collections={parentCollections()} />
            </Show>
            <Index each={items()}>
              {(item, index) => {
                const versionOpened = () => {
                  return Boolean(versionID() && index === items().length - 1);
                };
                const onClick = () => (versionOpened() ? returnToCurrent : undefined);
                const path = () => {
                  return item().path && !versionOpened()
                    ? `/${params.workspaceID || ""}${item().path}`
                    : undefined;
                };

                return (
                  <>
                    <BreadcrumbSeparator />
                    <Show
                      when={item().id}
                      fallback={
                        <Breadcrumb label={item().label} path={path()} onClick={onClick()} />
                      }
                      keyed
                    >
                      {(id) => (
                        <Dynamic
                          component={id.startsWith("ent_") ? EntryBreadcrumb : CollectionBreadcrumb}
                          id={id}
                          label={item().label}
                          onClick={onClick()}
                        />
                      )}
                    </Show>
                  </>
                );
              }}
            </Index>
            <Show when={isContentTitleLoading()}>
              <BreadcrumbSeparator />
              <Skeleton class="m-0.5 h-4 w-20 rounded" />
            </Show>
            <Show when={versionID()}>
              <Suspense
                fallback={
                  <>
                    <BreadcrumbSeparator />
                    <Skeleton class="m-0.5 h-4 w-24 rounded" />
                  </>
                }
              >
                <Show when={version()?.entryID === params.slug ? version() : undefined}>
                  {(currentVersion) => (
                    <>
                      <BreadcrumbSeparator />
                      <Button
                        badge
                        variant="ghost"
                        class="m-0.5 max-w-64 gap-1 p-0.5 text-sm"
                        title={currentVersion().name || currentVersion().entryName}
                      >
                        <span
                          class={clsx(
                            "h-3.5 w-3.5 shrink-0 text-base-400",
                            comparing() ? "i-lucide:git-compare-arrows" : "i-lucide:eye"
                          )}
                        />
                        <span class="truncate">
                          {currentVersion().name || currentVersion().entryName}
                        </span>
                      </Button>
                    </>
                  )}
                </Show>
                <Show
                  when={schemaVersion()?.schemaID === params.slug ? schemaVersion() : undefined}
                >
                  {(currentVersion) => (
                    <>
                      <BreadcrumbSeparator />
                      <Button
                        badge
                        variant="ghost"
                        class="m-0.5 max-w-64 gap-1 p-0.5 text-sm"
                        title={currentVersion().name || `Version ${currentVersion().version}`}
                      >
                        <span
                          class={clsx(
                            "h-3.5 w-3.5 shrink-0 text-base-400",
                            comparing() ? "i-lucide:git-compare-arrows" : "i-lucide:eye"
                          )}
                        />
                        <span class="truncate">
                          {currentVersion().name || `Version ${currentVersion().version}`}
                        </span>
                      </Button>
                    </>
                  )}
                </Show>
              </Suspense>
            </Show>
            <Show when={trashEntry()}>
              {(deleted) => (
                <>
                  <BreadcrumbSeparator />
                  <Button badge variant="ghost" class="m-0.5 max-w-64 gap-1 p-0.5 text-sm">
                    <span class="h-3.5 w-3.5 shrink-0 text-base-400 i-lucide:trash-2" />
                    <span class="flex min-w-0 items-center">
                      Deleted
                      <TimeAgo class="ml-1" date={deleted().deletedAt} placement="bottom" />
                    </span>
                  </Button>
                </>
              )}
            </Show>
            <div class="flex-1" />
          </span>
        </Show>
        <Show when={comparing()}>
          <Tooltip
            content={comparisonLayoutLabel()}
            placement="bottom"
            wrapperClass="hidden @7xl/editor:flex"
            fixed
          >
            <IconButton
              icon={inlineComparison() ? "i-lucide:columns-2" : "i-lucide:rows-2"}
              variant="ghost"
              onClick={() => {
                setSearchParams({ compareView: inlineComparison() ? undefined : "inline" });
              }}
              aria-label={comparisonLayoutLabel()}
            />
          </Tooltip>
        </Show>
        <Show when={versionID()}>
          <Tooltip content="Return to current" placement="bottom" fixed>
            <IconButton
              icon="i-lucide:file-output"
              variant="ghost"
              onClick={returnToCurrent}
              aria-label="Return to current"
            />
          </Tooltip>
        </Show>
        <Show when={trashView()}>
          <TrashEntryActions />
        </Show>
        <Show when={!readOnlyView() && hasSuggestions() && !canSuggest()}>
          <Tooltip
            content={comments.suggestionsShown() ? "Hide suggestions" : "Show suggestions"}
            placement="bottom"
            fixed
          >
            <IconButton
              icon={comments.suggestionsShown() ? "i-lucide:eye" : "i-lucide:eye-off"}
              variant="ghost"
              onClick={() => comments.setSuggestionsShown((shown) => !shown)}
              aria-label="Show suggestions"
              aria-pressed={comments.suggestionsShown()}
            />
          </Tooltip>
        </Show>
        <Show when={!readOnlyView() && entry()}>
          {(currentEntry) => (
            <div class="hidden md:block">
              <PublishingMenu entryID={currentEntry().id} onShownChange={setPublishingShown} />
            </div>
          )}
        </Show>
        <Show when={!readOnlyView() && canSuggest()}>
          <EditingModeMenu
            suggesting={suggesting()}
            canEdit={canUpdate()}
            compact={publishingShown()}
            suggestionsShown={hasSuggestions() ? comments.suggestionsShown() : undefined}
            setSuggesting={comments.setSuggesting}
            setSuggestionsShown={comments.setSuggestionsShown}
          />
        </Show>
        <Show when={!content.offline() && !readOnlyView() && schema() && schemaCollection()}>
          <SchemaApplication
            schemaID={schema()!.id}
            collectionID={schemaCollection()!.id}
            collectionName={schemaCollection()!.name}
            hasUnappliedChanges={schema()!.hasUnappliedChanges}
          />
        </Show>
        <Show when={!readOnlyView() && !content.offline() && canShare()}>
          <ShareButton entryID={entry()!.id} entryName={entry()!.name} />
        </Show>
        <RightSidePanelToggle />
        <MobileRightSidePanelMenu
          entryID={!readOnlyView() ? entry()?.id : undefined}
          entryTitle={items().at(-1)?.label}
        />
      </div>
    </Show>
  );
};

export { EditorToolbar };
