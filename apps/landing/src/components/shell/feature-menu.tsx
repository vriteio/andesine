import { APP_URL, checkSession, redirectAfterAuth } from "./auth";
import { ShellProviders } from "./shell-providers";
import { captureEvent } from "../shared/analytics";
import { links } from "../../links";
import clsx from "clsx";
import { DropdownMenu, type MenuItem } from "@andesine/components";
import { type Component, createSignal, type JSX, onCleanup, onMount, Show } from "solid-js";

interface Feature {
  title: string;
  icon: string;
  text: string;
  docs?: string;
  action?: string;
  demo?: boolean;
}

type FeatureItems = Array<MenuItem | (() => JSX.Element)>;
type FeatureID =
  | "schemas"
  | "publishing"
  | "access"
  | "settings"
  | "images"
  | "comments"
  | "workspace"
  | "draft"
  | "properties";

const FEATURES: Record<FeatureID, Feature> = {
  schemas: {
    title: "Schemas",
    icon: "i-tabler:pyramid",
    text: "Give every entry in a collection the same properties, like Status or Author, and content areas, like Summary.",
    docs: "/docs/organizing-content/schemas/"
  },
  publishing: {
    title: "Publishing",
    icon: "i-material-symbols:publish-rounded",
    text: "Publish entries to the API, your sites, and GitHub. Keep editing without changing what readers see.",
    docs: "/docs/publishing/publishing-and-channels/"
  },
  access: {
    title: "Access control",
    icon: "i-lucide:shield",
    text: "Restrict collections to the members and groups you choose, each with its own role. On the Pro plan.",
    docs: "/docs/workspace-administration/roles-and-permissions/",
    // Not on the Free plan, so there is nothing to try right away.
    action: "Sign up"
  },
  settings: {
    title: "Workspace settings",
    icon: "i-lucide:settings-2",
    text: "Invite your team, and manage API keys, webhooks, and extensions.",
    docs: "/docs/workspace-administration/members-and-invitations/"
  },
  images: {
    title: "Images",
    icon: "i-lucide:image",
    text: "Upload, paste, or import images, and reuse them in any entry. Find them by what they show.",
    docs: "/docs/writing/images/"
  },
  comments: {
    title: "Comments",
    icon: "i-lucide:message-square-text",
    text: "Comment on any part of an entry, reply in threads, and suggest edits.",
    docs: "/docs/writing/comments-and-suggestions/"
  },
  workspace: {
    title: "Your workspace",
    icon: "i-lucide:folder-tree",
    text: "These are the site's pages. In your own workspace, you can create, rename, and move anything.",
    docs: "/docs/organizing-content/collections-and-entries/"
  },
  properties: {
    title: "Properties",
    icon: "i-lucide:tags",
    text: "Add details like Status or Audience to any entry. Then filter, search, and fetch content by them.",
    docs: "/docs/organizing-content/schemas/",
    demo: true
  },
  draft: {
    title: "Keep your draft",
    icon: "i-lucide:file-pen-line",
    text: "Sign up to move this draft into your workspace. Until then, it stays in this browser.",
    action: "Sign up to keep it"
  }
};
const [opened, setOpened] = createSignal<FeatureID | null>(null);
const [anchor, setAnchor] = createSignal<{ x: number; y: number }>();

// Signed-in users go to the app; others to its sign-up page.
const signUp = async (): Promise<void> => {
  if (await checkSession()) return redirectAfterAuth();

  location.assign(`${APP_URL}/auth/sign-up`);
};
// Without a session, this opens the app's sign-in page.
const signIn = (): Promise<void> => redirectAfterAuth();
// A feature's overview and actions, as the sub-menu of a locked menu item.
const getFeatureItems = (id: FeatureID): FeatureItems => {
  const feature = FEATURES[id];
  const docsItems = feature.docs
    ? [
        {
          label: "Read the docs",
          icon: "i-lucide:book-open",
          onClick: () => location.assign(feature.docs!)
        }
      ]
    : [];

  // Features in the editor demo point there, in place of signing up.
  const actionItem: MenuItem = feature.demo
    ? {
        label: "Try the editor",
        icon: "i-lucide:play",
        onClick: () => location.assign(links.demo)
      }
    : {
        label: feature.action ?? "Sign up to try it",
        icon: "i-lucide:log-in",
        onClick: () => {
          captureEvent("feature_menu_sign_up", { feature: id });
          void signUp();
        }
      };

  return [
    () => {
      // Hover opens sub-menus, so this counts views, not clicks.
      captureEvent("feature_menu_viewed", { feature: id });

      return (
        <div class="flex flex-col gap-0.5 pb-1 md:w-64">
          {/* Sized and spaced as the menu's items. */}
          <div class="flex min-h-7 items-center gap-1 pl-0.5 md:min-h-0 md:px-1 md:py-0.5">
            <div
              class={clsx(
                feature.icon,
                "mx-0.5 h-5 w-5 shrink-0 bg-gradient-to-tr md:mx-0 md:h-4.5 md:w-4.5"
              )}
            />
            <span class="text-[16px] font-medium text-base-700 md:px-1 md:text-sm">
              {feature.title}
            </span>
          </div>
          <p class="relative m-0 pl-7.5 pr-1.5 text-sm leading-5 text-base-500 [text-wrap:balance] md:pr-1">
            <span class="absolute inset-y-0 left-3.5 w-px -translate-x-1/2 bg-base-200 md:left-3.25" />
            {feature.text}
          </p>
        </div>
      );
    },
    actionItem,
    ...docsItems
  ];
};
// For triggers outside menus and properties, the same menu opens in the bottom right, as notifications.
const openFeature = async (id: FeatureID): Promise<void> => {
  if (await checkSession()) return redirectAfterAuth();

  setAnchor(undefined);
  setOpened(id);
};
// The notifications' corner, 1.5rem from the edges.
const getCorner = (): { x: number; y: number } => {
  const inset = 1.5 * parseFloat(getComputedStyle(document.documentElement).fontSize);

  return { x: innerWidth - inset, y: innerHeight - inset };
};
const close = (): void => {
  setOpened(null);
};

const FeatureMenu: Component = () => {
  // The pages' sign-up links go to the app's page; without JavaScript, they open it directly.
  onMount(() => {
    const signUpFromLink = (event: MouseEvent): void => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const isPlainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

      if (link?.getAttribute("href") !== links.cloudSignUp || !isPlainClick) return;

      event.preventDefault();
      void signUp();
    };
    // The pages' read-only properties open their overview where clicked, or below them from the keyboard.
    const openProperties = (event: MouseEvent | KeyboardEvent): void => {
      const property =
        event.target instanceof Element ? event.target.closest("[data-property]") : null;
      const isKeyboardOpen = event instanceof KeyboardEvent;
      const isValueKey = isKeyboardOpen && ["Enter", " "].includes(event.key);

      if (!property || (isKeyboardOpen && !isValueKey)) return;

      // A keyboard press on the label's button also clicks it, at no point.
      const isPointerClick = event instanceof MouseEvent && event.detail > 0;
      const rect = property.getBoundingClientRect();

      event.preventDefault();
      setAnchor(
        isPointerClick
          ? { x: (event as MouseEvent).clientX, y: (event as MouseEvent).clientY }
          : { x: rect.left, y: rect.bottom }
      );
      setOpened("properties");
    };

    // Capturing runs before the view transition router follows the link.
    document.addEventListener("click", signUpFromLink, true);
    document.addEventListener("click", openProperties);
    document.addEventListener("keydown", openProperties);
    document.addEventListener("astro:before-swap", close);
    onCleanup(() => {
      document.removeEventListener("click", signUpFromLink, true);
      document.removeEventListener("click", openProperties);
      document.removeEventListener("keydown", openProperties);
      document.removeEventListener("astro:before-swap", close);
    });
  });

  return (
    <ShellProviders>
      <Show when={opened()} keyed>
        {(id) => (
          <DropdownMenu
            anchorPoint={anchor() ?? getCorner()}
            placement={anchor() ? "bottom-start" : "top-end"}
            // In the corner, no gap below the point, so both edges are 1.5rem away; a wobble draws the eye.
            offset={anchor() ? undefined : { mainAxis: 0 }}
            cardProps={
              anchor()
                ? undefined
                : {
                    class: "md:animate-[wobble_800ms_ease-in-out_150ms] motion-reduce:animate-none"
                  }
            }
            opened
            setOpened={(menuOpened) => !menuOpened && close()}
            portal
            items={getFeatureItems(id)}
          />
        )}
      </Show>
    </ShellProviders>
  );
};

export { FeatureMenu, getFeatureItems, openFeature, signIn };
export type { FeatureID };
