import {
  DocumentIDs,
  Title,
  EntryDocument,
  CollectionSchemaDocument,
  SchemaFieldOptional,
  Text,
  Paragraph,
  HardBreak,
  Image,
  Blockquote,
  BulletList,
  OrderedList,
  TaskList,
  ListItem,
  Property,
  Fragment,
  TableCell,
  TableHeader,
  TableRow
} from "@andesine/document/tiptap";
import { TitleValidation, titleValidationKey } from "./extensions/title-validation";
import { createCodeBlockNavigation } from "./ui/views/code-block-view/navigation";
import { findFormattableCodeBlock, formatCodeBlock } from "./lib/code-format";
import { Element } from "#editor/extensions/nodes/element";
import { Elements } from "./extensions/elements";
import { Images } from "./extensions/images";
import { Links, linksPluginKey } from "./extensions/links";
import { MAX_ENTRY_TITLE_LENGTH, normalizeEntryTitle } from "@andesine/document";
import { CodeBlock } from "#editor/extensions/nodes/code-block";
import { Heading } from "#editor/extensions/nodes/heading";
import { Link } from "#editor/extensions/marks/link";
import { Bold } from "#editor/extensions/marks/bold";
import { Code } from "#editor/extensions/marks/code";
import { Italic } from "#editor/extensions/marks/italic";
import { HorizontalRule } from "#editor/extensions/nodes/horizontal-rule";
import { Highlight } from "#editor/extensions/marks/highlight";
import { Superscript } from "#editor/extensions/marks/superscript";
import { Subscript } from "#editor/extensions/marks/subscript";
import { Strike } from "#editor/extensions/marks/strike";
import { TaskItem } from "#editor/extensions/nodes/task-item";
import { Table } from "#editor/extensions/nodes/table";
import { AssistantPrompt } from "./ui/assistant-prompt";
import { BubbleMenu } from "./ui/menus/bubble-menu";
import { GhostTextMenu } from "./ui/menus/ghost-text-menu";
import { LinkBubbleMenu } from "./ui/menus/link-menu";
import { BlockSelection as BlockSelectionMenu } from "./ui/block-selection";
import {
  type Component,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  Show,
  untrack
} from "solid-js";
import { Editor, getSchema, isTextSelection } from "@tiptap/core";
import { yXmlFragmentToProseMirrorRootNode } from "@tiptap/y-tiptap";
import { SlashMenu } from "./ui/menus/slash-menu";
import { BlockMenuArea } from "./ui/menus/block-menu";
import { ScrollShadow, createRef } from "@andesine/components";
import clsx from "clsx";
import {
  ResourceNameTracker,
  SchemaConstraints,
  FieldKeyboard,
  Separator,
  TrailingNode,
  Collaboration,
  CollaborationCaret,
  Placeholder,
  UniqueID,
  askAssistant,
  AssistantTarget,
  BlockSelection,
  Gapcursor,
  GhostText,
  Dropcursor,
  NodeCharacterLimit,
  VersionDiff,
  Comments,
  createSuggestionFork,
  drawSuggestedBlock,
  Suggesting,
  SuggestionApply,
  SuggestionPreview,
  syncOwnSuggestions,
  updateComments
} from "./extensions";
import { DragHandleMenu } from "./ui/drag-handle";
import type { SuggestedBlockProps } from "./extensions/suggestion-preview";
import type { WidgetComponentProps } from "./lib/create-widget-renderer";
import { getThreadAttributes } from "./lib/suggestion-render";
import type { EditorProps } from "./client-types";
import { useEditorProvider } from "./use-editor-provider";
import {
  createCodeBlockViewRenderer,
  createElementViewRenderer,
  createFragmentViewRenderer,
  createImageViewRenderer,
  createPropertyViewRenderer,
  createTableViewRenderer
} from "./ui/views";
import { getOwner, Portal } from "solid-js/web";
import { createMentionExtensions } from "./extensions/mentions";
import { PeopleContextProvider } from "./ui/people";
import { CommentCards } from "./ui/comments";

const EditorContent: Component<EditorProps> = (props) => {
  const [scrollableContainerRef, setScrollableContainerRef] = createRef<HTMLElement | null>(null);
  const [menuContainerRef, setMenuContainerRef] = createRef<HTMLElement | null>(null);
  const [editorContentElement, setEditorContentElement] = createSignal<HTMLElement | null>(null);
  const [forkRevision, setForkRevision] = createSignal(0);
  const owner = getOwner();
  const instances = new Set<Editor>();
  const collaborative = () => props.content === undefined;
  // A boolean, so new suggestions don't rebuild the editor.
  const suggestingMode = createMemo(() => Boolean(props.suggesting));
  const provider = useEditorProvider({
    url: () => props.url,
    token: () => props.token,
    doc: () => props.doc,
    enabled: collaborative,
    attempt: () => props.providerAttempt,
    beforeAttach: () => props.beforeProviderAttach,
    onProvider: () => props.onProvider,
    onError: () => props.onProviderSetupError,
    notify: props.notify
  });

  const SuggestedBlock: Component<SuggestedBlockProps & WidgetComponentProps> = (blockProps) => {
    // Untracked: new props would rebuild the editor; the widget key changes instead.
    const block = untrack(() => ({ ...blockProps }));

    return (
      <div {...getThreadAttributes(block.threadID)}>
        <ClientEditor
          content={{ type: "doc", content: [{ type: "title" }, block.block] }}
          editable={false}
          images={props.images}
          links={props.links}
          elementViews={props.elementViews}
          people={props.people}
          onEditor={(editor) => drawSuggestedBlock(editor, block)}
        />
      </div>
    );
  };
  const collaborationUser = () => {
    return props.collaborationUser || { name: "Anonymous", color: "#f59e0b" };
  };
  const editor = createMemo(() => {
    const contentElement = editorContentElement();
    const currentProvider = provider();
    const content = props.content;
    const editorMode = props.mode || "entry";

    // The element only ever holds the current instance, however often this runs before the effects.
    contentElement?.replaceChildren();

    if (!contentElement || (collaborative() && !currentProvider)) {
      return null;
    }

    const fork =
      currentProvider && suggestingMode() ? createSuggestionFork(currentProvider.document) : null;

    // Tracked, so restart() rebuilds the fork.
    if (fork) forkRevision();

    const collaborationExtensions = currentProvider
      ? [
          // Edits in the fork aren't shared, nor are the cursors in it.
          Collaboration.configure({
            awareness: fork ? null : currentProvider.awareness,
            canChangeImages: () => props.images?.enabled() ?? false,
            document: fork?.document ?? currentProvider.document
          }),
          ...(fork
            ? [
                Suggesting.configure({
                  fork,
                  suggesting: () => props.suggesting,
                  restart: () => setForkRevision((revision) => revision + 1),
                  owner,
                  renderBlock: SuggestedBlock
                })
              ]
            : [
                CollaborationCaret.configure({
                  provider: currentProvider,
                  user: collaborationUser()
                }),
                SuggestionApply.configure({
                  setApplied: async (id, applied) => props.comments?.setApplied(id, applied)
                })
              ])
        ]
      : [];
    const diffExtensions = props.diff ? [VersionDiff.configure({ ...props.diff, owner })] : [];
    const schemaExtensions = [
      SchemaConstraints.configure({ mode: editorMode, fields: () => props.schemaFields ?? [] }),
      ...(editorMode === "schema" ? [SchemaFieldOptional] : [])
    ];
    const titleExtensions =
      editorMode === "entry"
        ? [
            Title,
            TitleValidation.configure({
              validate: (title) => untrack(() => props.validateTitle?.(title)),
              initialTitle: () => untrack(() => props.initialTitle || "Untitled")
            }),
            NodeCharacterLimit.configure({ limits: { title: MAX_ENTRY_TITLE_LENGTH } })
          ]
        : [];
    const extensions = [
      // Basic
      editorMode === "entry" ? EntryDocument : CollectionSchemaDocument,
      Paragraph,
      Text,
      HardBreak,
      ...createMentionExtensions({
        people: () => props.people,
        onAssistant: (editor) => {
          askAssistant(
            editor,
            untrack(() => props.assistant)
          );
        }
      }),
      ...titleExtensions,
      Property.extend({
        addNodeView() {
          return createPropertyViewRenderer(
            owner,
            () => props.editable ?? true,
            editorMode === "schema"
          );
        }
      }),
      Fragment.extend({
        addNodeView() {
          return createFragmentViewRenderer(
            owner,
            () => props.editable ?? true,
            editorMode === "schema"
          );
        }
      }),
      // Marks
      Link,
      Bold,
      Code,
      Italic,
      Highlight,
      Superscript,
      Subscript,
      Strike,
      Image.extend({
        addNodeView() {
          return createImageViewRenderer(
            owner,
            () => props.editable ?? true,
            () => props.images
          );
        }
      }),
      Images.configure({ images: () => props.images, notify: props.notify }),
      Links.configure({ links: () => props.links }),
      Element.extend({
        addNodeView() {
          return createElementViewRenderer({
            owner,
            awareness: currentProvider?.awareness || null,
            schema: editorMode === "schema",
            user: collaborationUser,
            editable: () => props.editable ?? true,
            elementViews: props.elementViews
          });
        }
      }),
      Elements.configure({ notify: props.notify, elementViews: props.elementViews }),
      CodeBlock.extend({
        addKeyboardShortcuts() {
          return {
            ...this.parent?.(),
            "Mod-Shift-f": () => {
              const pos = findFormattableCodeBlock(this.editor);

              if (pos === null) return false;
              void formatCodeBlock(this.editor, pos, props.notify);
              return true;
            }
          };
        },
        addNodeView() {
          return createCodeBlockViewRenderer({
            awareness: currentProvider?.awareness || null,
            editable: () => props.editable ?? true,
            diff: props.diff,
            notify: props.notify
          });
        },
        addProseMirrorPlugins() {
          return [...(this.parent?.() || []), createCodeBlockNavigation(this.editor)];
        }
      }),
      // Simple blocks
      HorizontalRule,
      Heading,
      Blockquote,
      BulletList,
      OrderedList,
      TaskList,
      TaskItem,
      ListItem,
      Table.extend({
        addNodeView() {
          return createTableViewRenderer(owner, () => props.editable ?? true);
        }
      }),
      TableRow,
      TableCell,
      TableHeader,
      // Other
      ResourceNameTracker,
      ...schemaExtensions,
      DocumentIDs,
      UniqueID,
      Gapcursor,
      FieldKeyboard,
      Dropcursor,
      BlockSelection,
      Comments,
      AssistantTarget,
      ...diffExtensions,
      SuggestionPreview.configure({
        shown: () => untrack(() => props.comments?.showSuggestions ?? false),
        owner,
        renderBlock: SuggestedBlock,
        needsParent: (node) => {
          const name = node.type === "element" ? String(node.attrs?.name) : null;

          return Boolean(name && untrack(() => props.elementViews?.parents(name)));
        }
      }),
      ...collaborationExtensions,
      TrailingNode.configure({ mode: editorMode }),
      Placeholder.configure({ mode: editorMode, prompt: () => untrack(() => props.prompt) }),
      GhostText.configure({
        ghostText: () => untrack(() => props.ghostText),
        prompt: () => untrack(() => props.prompt)
      }),
      Separator
    ];
    const initialContent =
      currentProvider && editorMode === "schema"
        ? yXmlFragmentToProseMirrorRootNode(
            currentProvider.document.getXmlFragment("default"),
            getSchema(extensions)
          ).toJSON()
        : content;

    // Mounting renders node views, whose reads must not become dependencies of this memo.
    return untrack(() => {
      const instance = new Editor({
        content: initialContent,
        element: contentElement,
        editable: props.editable ?? true,
        extensions,
        editorProps: {
          attributes: {
            "class": `outline-none min-h-full`,
            "data-editor-mode": editorMode
          }
        },
        onUpdate: ({ editor }) => {
          // Keep title data out of the dependencies of whatever dispatches, e.g. an effect.
          untrack(() => {
            const titleNode = editor.state.doc.firstChild;

            // A fork's title is saved as a suggestion, not as a rename.
            if (fork) return;

            if (titleNode?.type.name !== "title") return;

            const title = normalizeEntryTitle(titleNode.textContent);

            if (!props.validateTitle?.(title)) props.onTitleChange?.(title);
          });
        }
      });

      instances.add(instance);
      // After the views, which still read the fork as the editor closes.
      instance.on("destroy", () => setTimeout(() => fork?.destroy()));

      return instance;
    });
  });

  createEffect(() => {
    const currentEditor = editor();

    if (!currentEditor || !props.validateTitle) return;

    const error = props.validateTitle(
      normalizeEntryTitle(currentEditor.state.doc.firstChild?.textContent || "")
    );

    if (error === titleValidationKey.getState(currentEditor.state)?.error) return;

    untrack(() => {
      return currentEditor.view.dispatch(
        currentEditor.state.tr.setMeta(titleValidationKey, "validate")
      );
    });
  });

  createEffect(() => {
    const currentEditor = editor();

    for (const instance of instances) {
      if (instance === currentEditor) continue;

      instance.destroy();
      instances.delete(instance);
    }
  });

  createEffect(() => {
    const currentEditor = editor();

    if (!currentEditor) return;

    currentEditor.setEditable(props.editable ?? true);
    // Plugins like the trailing node skip read-only editors, so they run again here.
    currentEditor.view.dispatch(currentEditor.state.tr);
  });

  createEffect(() => {
    const currentEditor = editor();
    const threads = props.comments?.threads ?? [];

    if (currentEditor) untrack(() => updateComments(currentEditor, { threads }));
  });

  // Some suggested elements draw only inside their parent's view, which can start later.
  createEffect(
    on(
      () => [props.comments?.showSuggestions, props.elementViews?.list()],
      () => editor()?.commands.updateDecorations("suggestionPreview"),
      { defer: true }
    )
  );

  createEffect(() => {
    const currentEditor = editor();
    const own = props.suggesting?.own;

    if (currentEditor && own) untrack(() => syncOwnSuggestions(currentEditor, own));
  });

  // Placeholders draw again only after a transaction.
  createEffect(
    on([editor, () => props.prompt?.text], ([currentEditor]) => {
      if (currentEditor) currentEditor.view.dispatch(currentEditor.state.tr);
    })
  );

  // Entry links show their entries' current titles, e.g. after a rename.
  createEffect(() => {
    const currentEditor = editor();

    if (!currentEditor) return;

    props.links?.entries();
    untrack(() =>
      currentEditor.view.dispatch(currentEditor.state.tr.setMeta(linksPluginKey, true))
    );
  });

  createEffect(() => {
    const currentEditor = editor();

    if (!currentEditor) return;

    const cleanup = props.onEditor?.(currentEditor);

    onCleanup(() => {
      cleanup?.();
    });
  });

  createEffect(() => {
    const scrollContainer = scrollableContainerRef();

    if (!scrollContainer) return;

    props.onScrollContainer?.(scrollContainer);

    onCleanup(() => {
      props.onScrollContainer?.(null);
    });
  });

  const editableEditor = () => (props.editable === false ? null : editor());
  // Read-only commenters get comment-only menus.
  const readOnlyCommenting = () => props.editable === false && Boolean(props.comments?.canComment);
  const menuEditor = () => (props.editable === false && !readOnlyCommenting() ? null : editor());

  onCleanup(() => {
    instances.forEach((instance) => instance.destroy());
  });

  createEffect(() => {
    const isInsideBubbleMenu = (event: PointerEvent): boolean => {
      const target = event.target as HTMLElement | null;

      return !!target?.closest?.(".tippy-box");
    };
    const onDown = (event: PointerEvent) => {
      if (isInsideBubbleMenu(event)) return;
    };
    const onUp = (event: PointerEvent) => {
      if (isInsideBubbleMenu(event)) return;

      const currentEditor = menuEditor();

      if (
        currentEditor &&
        !currentEditor.state.selection.empty &&
        isTextSelection(currentEditor.state.selection)
      ) {
        setTimeout(() => {
          currentEditor.view.dispatch(currentEditor.state.tr.setMeta("forceUpdate", true));
        }, 10);
      }
    };

    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    onCleanup(() => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
    });
  });

  // The trailing paragraph for optional fields depends on them.
  createEffect(
    on(
      () => props.schemaFields,
      () => {
        const currentEditor = editor();

        if (currentEditor) currentEditor.view.dispatch(currentEditor.state.tr);
      },
      { defer: true }
    )
  );

  // In code block editors too, as those keep their keys from ProseMirror.
  createEffect(() => {
    const currentEditor = editableEditor();
    const handleSaveShortcut = (event: KeyboardEvent) => {
      const isSaveShortcut =
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === "s";
      const insideEditor =
        event.target === document.body ||
        (event.target instanceof Node && scrollableContainerRef()?.contains(event.target));

      if (!currentEditor || !isSaveShortcut || !insideEditor) return;

      const pos = findFormattableCodeBlock(currentEditor);

      event.preventDefault();

      if (pos === null) props.notify?.("info", "Andesine saves your content automatically");
      else void formatCodeBlock(currentEditor, pos, props.notify);
    };

    window.addEventListener("keydown", handleSaveShortcut, true);
    onCleanup(() => window.removeEventListener("keydown", handleSaveShortcut, true));
  });

  return (
    <BlockSelectionMenu editor={editableEditor()} scrollableContainerRef={scrollableContainerRef}>
      <div class="overflow-hidden relative flex h-full w-full">
        <ScrollShadow scrollableContainerRef={scrollableContainerRef} />
        <div
          class={clsx("relative z-0 w-full overflow-x-hidden overflow-y-auto", props.class)}
          ref={setScrollableContainerRef}
          data-editor-scrollable-container
        >
          <div
            class="absolute inset-0 z-20 pointer-events-none not-prose [&>*]:pointer-events-auto"
            data-editor-menu-container
            ref={setMenuContainerRef}
          />
          <BlockMenuArea
            editor={menuEditor()}
            readOnly={props.editable === false}
            assistant={props.assistant}
            blockActions={props.blockActions}
            comments={props.comments}
            elementViews={props.elementViews}
            links={props.links}
            icons={props.icons}
            templates={props.templates}
            menuContainerRef={menuContainerRef}
            notify={(type, text) => props.notify?.(type, text)}
          >
            <div class="w-full flex flex-col items-center">
              <div
                class="w-full prose-editor z-1 max-w-[44rem] prose prose-headings:font-semibold prose-headings:text-base-700 prose-bold:text-base-700 flex flex-col relative"
                id="editor-container"
              >
                {/* The keyed editor, so menu cleanups don't read the memo while it's disposed */}
                <Show when={editableEditor()} keyed>
                  {(currentEditor) => (
                    <>
                      {/* Order of menus is important, as every `registerPlugin()` call re-triggers `onDestroy` */}
                      <SlashMenu
                        editor={currentEditor}
                        menuContainerRef={menuContainerRef}
                        mode={props.mode || "entry"}
                        elementViews={props.elementViews}
                        assistant={props.assistant}
                        templates={props.templates}
                        suggestedItem={props.prompt?.menuItem}
                        onBlockAdd={props.onBlockAdd}
                      />
                      <BubbleMenu
                        editor={currentEditor}
                        links={props.links}
                        assistant={props.assistant}
                        comments={props.comments}
                        menuContainerRef={menuContainerRef}
                      />
                      <LinkBubbleMenu
                        editor={currentEditor}
                        links={props.links}
                        assistant={props.assistant}
                        menuContainerRef={menuContainerRef}
                      />
                      <GhostTextMenu
                        editor={currentEditor}
                        ghostText={props.ghostText}
                        prompt={props.prompt}
                      />
                      <DragHandleMenu editor={currentEditor} menuContainerRef={menuContainerRef} />
                      <AssistantPrompt
                        editor={currentEditor}
                        assistant={props.assistant}
                        menuContainerRef={menuContainerRef}
                      />
                    </>
                  )}
                </Show>
                <Show when={props.comments && menuContainerRef() ? editor() : null} keyed>
                  {(currentEditor) => (
                    <Portal mount={menuContainerRef()!}>
                      <CommentCards
                        editor={currentEditor}
                        comments={props.comments!}
                        elementViews={props.elementViews}
                      />
                    </Portal>
                  )}
                </Show>
                <Show when={readOnlyCommenting() && editor()} keyed>
                  {(currentEditor) => (
                    <BubbleMenu
                      editor={currentEditor}
                      comments={props.comments}
                      readOnly
                      menuContainerRef={menuContainerRef}
                    />
                  )}
                </Show>
                <Show when={props.staticTitle} keyed>
                  {(title) => (
                    <header class="not-prose" data-type="title" data-static-editor-title>
                      <h1>{title}</h1>
                    </header>
                  )}
                </Show>
                <div ref={setEditorContentElement} class="min-h-full" />
              </div>
            </div>
          </BlockMenuArea>
        </div>
      </div>
    </BlockSelectionMenu>
  );
};
// Around the editor's owner, so node views rendered with it get the people too.
const ClientEditor: Component<EditorProps> = (props) => (
  <PeopleContextProvider value={() => props.people}>
    <EditorContent {...props} />
  </PeopleContextProvider>
);

export { ClientEditor };
export type { EditorMode, EditorProps } from "./client-types";
export type {
  EditorProvider,
  EditorProviderSetup,
  EditorProviderSetupResult
} from "./client-types";
