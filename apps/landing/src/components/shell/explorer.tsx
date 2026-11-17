import {
  createDraft,
  deleteDraft,
  type Draft,
  getDraftHref,
  onDraftsChange,
  readDrafts
} from "./drafts";
import {
  collections,
  docsLink,
  type NavigationCollection,
  type NavigationLink
} from "../../navigation";
import { links } from "../../links";
import {
  Button,
  DropdownMenu,
  DropdownProvider,
  IconButton,
  type MenuItem
} from "@andesine/components";
import { navigate } from "astro:transitions/client";
import {
  type Component,
  createSignal,
  For,
  type JSX,
  onCleanup,
  onMount,
  type ParentComponent,
  Show
} from "solid-js";
import clsx from "clsx";

interface OptionsMenuProps {
  title: string;
  items: MenuItem[][];
  class?: string;
}

interface ExplorerItemProps {
  icon: JSX.Element;
  label: string;
  topLevel?: boolean;
  href?: string;
  outside?: boolean;
  opened?: boolean;
  expanded?: boolean;
  status?: JSX.Element;
  menu?: MenuItem[][];
  onClick?(): void;
}

interface ExplorerEntryProps {
  link: NavigationLink;
  current: string;
  topLevel?: boolean;
}

interface ExplorerLevelProps {
  collection: NavigationCollection;
  current: string;
  topLevel?: boolean;
  restricted?: boolean;
  menu: MenuItem[][];
}

interface ExplorerProps {
  current: string;
}

const labelClass =
  "line-clamp-1 flex-1 text-start outline-none after:absolute after:inset-0 after:rounded-[inherit]";
const pathOf = (href: string): string => new URL(href, "https://andesine.app").pathname;
const createEntry = (): void => {
  void navigate(getDraftHref(createDraft().id));
};
const SignInPrompt: Component = () => (
  <div class="flex flex-col gap-2 p-1">
    <p class="text-sm text-gray-500">Sign up to use it in your own workspace.</p>
    <div class="flex gap-1">
      <Button link={links.cloudSignUp} variant="primary" class="flex-1 text-center">
        Sign up
      </Button>
      <Button link={links.cloudApp} variant="secondary" class="flex-1 text-center">
        Sign in
      </Button>
    </div>
  </div>
);
// Opens the sign-in prompt in place of an action that needs an account.
const signIn = (item: MenuItem): MenuItem => ({ ...item, items: [() => <SignInPrompt />] });
const newCollection = signIn({
  label: "New collection",
  icon: "i-material-symbols:create-new-folder-outline-rounded"
});
const publish = signIn({ label: "Publish current", icon: "i-material-symbols:publish-rounded" });
const collectionMenu: MenuItem[][] = [
  [signIn({ label: "New entry", icon: "i-lucide:file-plus-2" }), newCollection],
  [signIn({ label: "Add schema", icon: "i-tabler:pyramid-plus" })],
  [signIn({ label: "Manage access", icon: "i-lucide:shield" })],
  [signIn({ label: "Publish collection", icon: "i-material-symbols:publish-rounded" })],
  [signIn({ label: "Delete", icon: "i-lucide:trash", color: "danger" })]
];
const createMenu: MenuItem[][] = [
  [{ label: "New entry", icon: "i-lucide:file-plus-2", onClick: createEntry }, newCollection]
];
const getEntryMenu = (href: string): MenuItem[][] => [
  [
    {
      label: "Copy link",
      icon: "i-lucide:link",
      onClick: () => navigator.clipboard.writeText(new URL(href, location.origin).href)
    }
  ],
  [signIn({ label: "Rename entry", icon: "i-lucide:pencil" })],
  [publish],
  [signIn({ label: "Delete", icon: "i-lucide:trash", color: "danger" })]
];
const getDraftMenu = (draft: Draft, opened: boolean): MenuItem[][] => [
  [publish],
  [
    {
      label: "Delete",
      icon: "i-lucide:trash",
      color: "danger",
      onClick: () => {
        deleteDraft(draft.id);
        if (opened) void navigate("/");
      }
    }
  ]
];
const OptionsMenu: Component<OptionsMenuProps> = (props) => {
  const [mounted, setMounted] = createSignal(false);
  const [opened, setOpened] = createSignal(false);

  // Inside the phone sheet's top layer, a portal would render below it.
  const portal = (): boolean => !matchMedia("(max-width: 767.9px)").matches;

  onMount(() => setMounted(true));

  // The menu does not hydrate, so it renders only on the client, as in the app.
  return (
    <Show when={mounted()}>
      <DropdownMenu
        title={props.title}
        cardProps={{ class: "w-52" }}
        opened={opened()}
        setOpened={setOpened}
        mobileSheetDragFromContent={false}
        portal={portal()}
        items={props.items}
        trigger={() => (
          <div class={clsx(!opened() && props.class)}>
            <IconButton
              aria-label={`${props.title} options`}
              icon="i-lucide:ellipsis-vertical"
              variant="ghost"
            />
          </div>
        )}
      />
    </Show>
  );
};
// Copies the app's tree item: `apps/web/src/components/tree/tree-item.tsx`.
const ExplorerItem: Component<ExplorerItemProps> = (props) => (
  <div
    class={clsx(
      "group relative flex min-h-7 w-full min-w-0 flex-1 items-center gap-1 rounded-r-lg pl-0.5 font-medium @hover:bg-gradient-to-r @hover:from-gray-500/10 @hover:to-transparent",
      props.topLevel && "rounded-l-lg"
    )}
  >
    <div class="flex h-6 w-6 shrink-0 items-center justify-center">{props.icon}</div>
    <Show
      when={props.href}
      fallback={
        <button
          type="button"
          aria-expanded={props.expanded}
          class={labelClass}
          onClick={props.onClick}
        >
          {props.label}
        </button>
      }
    >
      <a
        href={props.href}
        aria-current={props.opened ? "page" : undefined}
        data-astro-reload={props.outside || undefined}
        class={labelClass}
      >
        {props.label}
      </a>
    </Show>
    <div class="relative flex h-7 w-7 shrink-0 items-center justify-center">
      <Show when={props.menu}>
        {(menu) => (
          <OptionsMenu
            title={props.label}
            items={menu()}
            class="opacity-20 media-mouse:opacity-0 media-mouse:group-hover:opacity-100"
          />
        )}
      </Show>
      <div
        class={clsx(
          "pointer-events-none absolute inset-0 items-center justify-center",
          props.menu ? "hidden media-mouse:flex media-mouse:group-hover:hidden" : "flex"
        )}
      >
        {props.status}
      </div>
    </div>
  </div>
);
const ExplorerEntry: Component<ExplorerEntryProps> = (props) => {
  const opened = pathOf(props.link.href) === props.current;
  const outside = props.link === docsLink;

  return (
    <ExplorerItem
      topLevel={props.topLevel}
      label={props.link.label}
      href={props.link.href}
      outside={outside}
      opened={opened}
      menu={outside ? undefined : getEntryMenu(props.link.href)}
      icon={
        <div
          class={clsx(
            "h-full w-full text-gray-400",
            outside ? "i-lucide:globe" : "i-lucide:file-text"
          )}
        />
      }
      status={
        <Show
          when={opened}
          fallback={
            <Show when={outside}>
              <div
                title="Opens the docs site"
                class="i-lucide:arrow-up-right h-4 w-4 text-gray-400 opacity-0 transition-opacity group-hover:opacity-100"
              />
            </Show>
          }
        >
          <div class="i-lucide:eye h-4 w-4 bg-gradient-to-tr from-secondary via-primary to-secondary" />
        </Show>
      }
    />
  );
};
// Copies the app's collection and tree level: `explorer-collection.tsx`, `tree-level.tsx`.
const ExplorerLevel: ParentComponent<ExplorerLevelProps> = (props) => {
  const [expanded, setExpanded] = createSignal(true);

  return (
    <div class="flex flex-col">
      <ExplorerItem
        topLevel={props.topLevel}
        label={props.collection.label}
        expanded={expanded()}
        menu={props.menu}
        onClick={() => setExpanded(!expanded())}
        icon={
          <div class="relative flex items-center justify-center">
            <div
              class={clsx(
                "h-6 w-6 text-gray-400",
                expanded()
                  ? "i-material-symbols:folder-open-rounded"
                  : "i-material-symbols:folder-rounded"
              )}
            />
            <Show when={props.restricted}>
              <div
                title="Restricted access"
                class="absolute -bottom-0.5 -right-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-gray-100/80"
              >
                <div class="i-material-symbols:lock h-2 w-2 text-gray-500" />
              </div>
            </Show>
          </div>
        }
      />
      <Show when={expanded()}>
        <div class="mt-0.5 flex">
          <div class="flex min-w-3.5 items-center justify-end pl-0.5">
            <div class="h-full w-px rounded-full bg-gray-300" />
          </div>
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <For each={props.collection.collections}>
              {(collection) => (
                <ExplorerLevel
                  collection={collection}
                  current={props.current}
                  menu={props.menu}
                  restricted={props.restricted}
                />
              )}
            </For>
            <For each={props.collection.links}>
              {(link) => <ExplorerEntry link={link} current={props.current} />}
            </For>
            {props.children}
          </div>
        </div>
      </Show>
    </div>
  );
};
// The visitor's local drafts, which the editor demo opens.
const DraftsCollection: Component = () => {
  const [drafts, setDrafts] = createSignal<Draft[]>([]);
  const [openedID, setOpenedID] = createSignal<string | null>(null);

  const update = (): void => {
    const onDraftPage = location.pathname === "/try/";

    setDrafts(readDrafts());
    setOpenedID(onDraftPage ? new URLSearchParams(location.search).get("draft") : null);
  };

  onMount(() => {
    update();
    onCleanup(onDraftsChange(update));
  });

  return (
    <ExplorerLevel collection={{ label: "Drafts" }} current="" menu={createMenu} topLevel>
      <For each={drafts()}>
        {(draft) => (
          <ExplorerItem
            label={draft.title}
            href={getDraftHref(draft.id)}
            opened={draft.id === openedID()}
            menu={getDraftMenu(draft, draft.id === openedID())}
            icon={<div class="i-lucide:file-text h-full w-full text-gray-400" />}
            status={
              <Show when={draft.id === openedID()}>
                <div class="i-lucide:pen-line h-4 w-4 bg-gradient-to-tr from-secondary via-primary to-secondary" />
              </Show>
            }
          />
        )}
      </For>
      <ExplorerItem
        label="New entry"
        onClick={createEntry}
        icon={<div class="i-lucide:plus h-5 w-5 text-gray-400" />}
      />
    </ExplorerLevel>
  );
};
// Copies the app's explorer panel: `apps/web/src/pages/workspace/side-panel/explorer/index.tsx`.
const Explorer: Component<ExplorerProps> = (props) => (
  <DropdownProvider>
    <nav
      aria-label="Explorer"
      class="flex min-h-0 w-full flex-1 select-none flex-col overflow-y-auto px-1"
    >
      <div class="group sticky top-0 z-20 -mx-1 flex h-9 shrink-0 items-center gap-2 bg-white px-1 md:bg-gray-100">
        <h2 class="flex-1 text-2xl font-semibold">Explorer</h2>
        <OptionsMenu
          title="Explorer"
          items={createMenu}
          class="opacity-20 media-mouse:opacity-0 media-mouse:group-hover:opacity-100"
        />
      </div>
      <div class="flex flex-col gap-0.5">
        <DraftsCollection />
        <For each={collections}>
          {(collection) => (
            <ExplorerLevel
              collection={collection}
              current={props.current}
              menu={collectionMenu}
              topLevel
              restricted
            />
          )}
        </For>
        <ExplorerEntry link={docsLink} current={props.current} topLevel />
      </div>
    </nav>
  </DropdownProvider>
);

export { Explorer };
