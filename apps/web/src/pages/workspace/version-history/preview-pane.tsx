import { createRef } from "@andesine/components";
import {
  createVersionComparison,
  Editor,
  type EditorMode,
  type EditorProps
} from "@andesine/editor";
import { useSearchParams } from "@solidjs/router";
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  Show,
  Suspense
} from "solid-js";
import { config } from "#web/lib/api";
import { createElementViews } from "#web/components/extensions/workspace-element-views";
import {
  EDITOR_CONTENT_PADDING,
  EditorContentSkeleton,
  EditorLoadErrorView
} from "../editor/editor-pane-states";

interface VersionDocument {
  document: EditorDocument;
}
interface VersionPreviewPaneProps {
  currentDocument(): EditorDocument | undefined;
  currentError(): boolean;
  currentImages?: EditorProps["images"];
  currentUnavailableDescription: string;
  mode?: EditorMode;
  images?: EditorProps["images"];
  links?: EditorProps["links"];
  staticTitle?: string;
  version(): VersionDocument | undefined;
  versionError(): boolean;
  versionUnavailableDescription: string;
}
interface VersionPreviewContentProps extends VersionPreviewPaneProps {
  wide: boolean;
}
type EditorDocument = NonNullable<EditorProps["content"]>;

const DIFF_CONTENT_PADDING = "px-4 pb-5 pt-5 md:px-12 md:pb-10 md:pt-9";
const SIDE_BY_SIDE_CONTENT_PADDING = "px-4 pb-5 pt-12 md:px-12 md:pb-10 md:pt-9";
const SIDE_BY_SIDE_MIN_WIDTH = 1280;

const getDocumentImageIDs = (document?: EditorDocument): Set<string> => {
  const assetIDs = new Set<string>();
  const visit = (node: EditorDocument) => {
    if (node.type === "image" && typeof node.attrs?.assetID === "string") {
      assetIDs.add(node.attrs.assetID);
    }

    for (const child of node.content || []) visit(child);
  };

  if (document) visit(document);

  return assetIDs;
};

const VersionPreviewSkeleton: Component = () => {
  return (
    <div class="relative h-full w-full overflow-hidden">
      <EditorContentSkeleton class={EDITOR_CONTENT_PADDING} />
    </div>
  );
};
const VersionPreviewContent: Component<VersionPreviewContentProps> = (props) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [previousScrollContainer, setPreviousScrollContainer] = createSignal<HTMLElement | null>(
    null
  );
  const [currentScrollContainer, setCurrentScrollContainer] = createSignal<HTMLElement | null>(
    null
  );
  const elementViews = config.PUBLIC_EXTENSIONS_ENABLED ? createElementViews() : undefined;
  const comparing = () => Boolean(searchParams.compare);
  const inlineComparison = () => !props.wide || searchParams.compareView === "inline";
  const inlineImages = createMemo(() => {
    const versionImages = props.images;
    const currentImages = props.currentImages;
    const versionImageIDs = getDocumentImageIDs(props.version()?.document);

    if (!versionImages) return currentImages;
    if (!currentImages || currentImages === versionImages) return versionImages;

    return {
      ...versionImages,
      load: (assetID: string, signal: AbortSignal, onCached?: (file: Blob) => void) => {
        const source = versionImageIDs.has(assetID) ? versionImages : currentImages;

        return source.load(assetID, signal, onCached);
      }
    };
  });
  const close = () => {
    setSearchParams({
      version: undefined,
      snapshotID: undefined,
      compare: undefined,
      compareView: undefined
    });
  };
  const stopComparing = () => {
    setSearchParams({ compare: undefined, compareView: undefined });
  };

  createEffect(() => {
    const previousContainer = previousScrollContainer();
    const currentContainer = currentScrollContainer();

    let synchronizing = false;
    let synchronizationFrame: number | undefined;

    if (!previousContainer || !currentContainer) return;

    const synchronize = (source: HTMLElement, target: HTMLElement) => {
      const sourceRange = source.scrollHeight - source.clientHeight;
      const targetRange = target.scrollHeight - target.clientHeight;
      const targetScrollTop = sourceRange > 0 ? (source.scrollTop / sourceRange) * targetRange : 0;

      if (synchronizing || Math.abs(target.scrollTop - targetScrollTop) < 1) return;

      synchronizing = true;
      target.scrollTop = targetScrollTop;
      synchronizationFrame = requestAnimationFrame(() => {
        synchronizing = false;
      });
    };
    const synchronizePrevious = () => synchronize(previousContainer, currentContainer);
    const synchronizeCurrent = () => synchronize(currentContainer, previousContainer);

    synchronizePrevious();
    previousContainer.addEventListener("scroll", synchronizePrevious, { passive: true });
    currentContainer.addEventListener("scroll", synchronizeCurrent, { passive: true });
    onCleanup(() => {
      previousContainer.removeEventListener("scroll", synchronizePrevious);
      currentContainer.removeEventListener("scroll", synchronizeCurrent);

      if (synchronizationFrame !== undefined) cancelAnimationFrame(synchronizationFrame);
    });
  });

  return (
    <Show
      when={!props.versionError() ? props.version() : undefined}
      keyed
      fallback={
        <EditorLoadErrorView
          title="Version unavailable"
          description={props.versionUnavailableDescription}
          actionIcon="i-lucide:arrow-left"
          actionLabel="Return to current"
          onAction={close}
        />
      }
    >
      {(selectedVersion) => (
        <Show
          when={comparing()}
          fallback={
            <div class="h-full w-full overflow-hidden">
              <Editor
                class={EDITOR_CONTENT_PADDING}
                content={selectedVersion.document}
                images={props.images}
                editable={false}
                links={props.links}
                elementViews={elementViews}
                mode={props.mode}
                staticTitle={props.staticTitle}
              />
            </div>
          }
        >
          <Show
            when={!props.currentError() ? props.currentDocument() : undefined}
            keyed
            fallback={
              <EditorLoadErrorView
                title="Comparison unavailable"
                description={props.currentUnavailableDescription}
                actionIcon="i-lucide:arrow-left"
                actionLabel="Show version"
                onAction={stopComparing}
              />
            }
          >
            {(currentDocument) => {
              const comparison = createMemo(() => {
                return createVersionComparison(selectedVersion.document, currentDocument);
              });

              return (
                <Show
                  when={inlineComparison()}
                  fallback={
                    <div class="flex h-full min-h-0 w-full">
                      <div class="relative min-h-0 flex-1 overflow-hidden px-1">
                        <Editor
                          class={SIDE_BY_SIDE_CONTENT_PADDING}
                          content={comparison().previous.content}
                          diff={{ changes: comparison().previous.changes }}
                          images={props.images}
                          editable={false}
                          links={props.links}
                          elementViews={elementViews}
                          mode={props.mode}
                          staticTitle={props.staticTitle}
                          onScrollContainer={setPreviousScrollContainer}
                        />
                      </div>
                      <div class="h-full w-px shrink-0 bg-gradient-to-b from-base-200/0 via-base-200 to-base-200/0" />
                      <div class="relative min-h-0 flex-1 overflow-hidden px-1">
                        <Editor
                          class={SIDE_BY_SIDE_CONTENT_PADDING}
                          content={comparison().current.content}
                          diff={{ changes: comparison().current.changes }}
                          images={props.currentImages || props.images}
                          editable={false}
                          links={props.links}
                          elementViews={elementViews}
                          mode={props.mode}
                          staticTitle={props.staticTitle}
                          onScrollContainer={setCurrentScrollContainer}
                        />
                      </div>
                    </div>
                  }
                >
                  <div class="h-full w-full overflow-hidden">
                    <Editor
                      class={DIFF_CONTENT_PADDING}
                      content={comparison().inline.content}
                      diff={{ changes: comparison().inline.changes }}
                      images={inlineImages()}
                      editable={false}
                      links={props.links}
                      elementViews={elementViews}
                      mode={props.mode}
                      staticTitle={props.staticTitle}
                    />
                  </div>
                </Show>
              );
            }}
          </Show>
        </Show>
      )}
    </Show>
  );
};
const VersionPreviewPane: Component<VersionPreviewPaneProps> = (props) => {
  const [container, setContainer] = createRef<HTMLElement | null>(null);
  const [wide, setWide] = createSignal(false);

  createEffect(() => {
    const currentContainer = container();

    if (!currentContainer || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(([entry]) => {
      setWide((entry?.contentRect.width ?? 0) >= SIDE_BY_SIDE_MIN_WIDTH);
    });

    observer.observe(currentContainer);
    onCleanup(() => observer.disconnect());
  });

  return (
    <div ref={setContainer} class="relative min-h-0 w-full flex-1 overflow-hidden">
      <Suspense fallback={<VersionPreviewSkeleton />}>
        <VersionPreviewContent {...props} wide={wide()} />
      </Suspense>
    </div>
  );
};

export { VersionPreviewPane };
