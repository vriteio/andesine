import { entryClass } from "./entry-blocks";
import { ShellProviders } from "./shell-providers";
import { captureEvent } from "../shared/analytics";
import { withCode } from "../shared/content-blocks";
import { type ScreenshotImage } from "../shared/screenshot";
import { links } from "../../links";
import { Button, Dialog, IconButton, Tooltip } from "@andesine/components";
import clsx from "clsx";
import { type Component, createSignal, For, onCleanup, onMount, Show } from "solid-js";

interface OpenedScreenshot {
  label: string;
  image: ScreenshotImage;
  inlineImage: HTMLElement;
}

// Morphs the page's image into the dialog's and back; without support, or with reduced motion, it only updates.
const transition = async (update: () => Promise<void> | void): Promise<void> => {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!document.startViewTransition || reducedMotion) return update();

  // The mobile bar's sheet names would draw it above the dialog until the transition ends.
  const anchors = document.querySelectorAll<HTMLElement>("[data-mobile-sheet-anchor]");

  anchors.forEach((anchor) => (anchor.style.viewTransitionName = "none"));

  try {
    await document.startViewTransition(update).finished;
  } finally {
    anchors.forEach((anchor) => anchor.style.removeProperty("view-transition-name"));
  }
};
// The dialog mounts a moment later; timers, as frames pause while a transition updates.
const waitFor = async (element: () => HTMLElement | undefined): Promise<void> => {
  for (let tick = 0; tick < 20 && !element(); tick++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

// Enlarges a `FramedScreenshot` on click, with what it shows.
const ScreenshotDialog: Component = () => {
  const [opened, setOpened] = createSignal<OpenedScreenshot | null>(null);
  const [loaded, setLoaded] = createSignal(false);
  // Separate from `opened`, so the content stays while the dialog closes.
  const [visible, setVisible] = createSignal(false);
  const [imageBox, setImageBox] = createSignal<HTMLElement>();

  const close = (): void => {
    const inlineImage = opened()?.inlineImage;

    if (!inlineImage || !visible()) return;

    void transition(() => {
      setImageBox(undefined);
      inlineImage.style.viewTransitionName = "screenshot";
      setVisible(false);
    }).finally(() => inlineImage.style.removeProperty("view-transition-name"));
  };
  // Pages swap without a transition; the next page has no image to morph into.
  const closeNow = (): void => {
    setImageBox(undefined);
    setVisible(false);
  };

  onMount(() => {
    const open = (event: MouseEvent): void => {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-screenshot]")
          : null;
      const isPlainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

      if (!link || !isPlainClick) return;

      const label = link.dataset.screenshot!;
      const inlineImage = link.querySelector("img")!;

      event.preventDefault();
      captureEvent("screenshot_opened", { label });
      setLoaded(false);
      inlineImage.style.viewTransitionName = "screenshot";
      void transition(async () => {
        inlineImage.style.removeProperty("view-transition-name");
        setOpened({ label, image: JSON.parse(link.dataset.screenshotImage!), inlineImage });
        setVisible(true);
        await waitFor(imageBox);
      });
    };

    // Capturing runs before the view transition router follows the link.
    document.addEventListener("click", open, true);
    document.addEventListener("astro:before-swap", closeNow);
    onCleanup(() => {
      document.removeEventListener("click", open, true);
      document.removeEventListener("astro:before-swap", closeNow);
    });
  });

  return (
    <ShellProviders>
      <Dialog
        opened={visible()}
        onOverlayClick={close}
        size="xlarge"
        cardClass="relative max-h-[calc(100dvh-3rem)] w-[calc(100vw-2.75rem)] gap-0 overflow-y-auto p-0 lg:w-auto lg:flex-row lg:overflow-hidden"
        aria-label={opened()?.label}
      >
        <Show when={opened()}>
          {(screenshot) => (
            <>
              {/* First, so the dialog focuses it on open. */}
              <IconButton
                icon="i-lucide:x"
                aria-label="Close"
                class="absolute right-2 top-2 z-1"
                onClick={close}
              />
              {/* Sized to the image, within the screen beside the 20rem text. */}
              <div
                class={clsx(
                  "relative aspect-[var(--ratio)] w-full shrink-0 bg-base-100 lg:w-[min(calc(100vw-25rem),calc((100dvh-5rem)*var(--ratio)),100rem)]",
                  // While closing, only the image moving back to the page shows.
                  !visible() && "invisible"
                )}
                ref={setImageBox}
                style={{
                  "--ratio": screenshot().image.width / screenshot().image.height,
                  "view-transition-name": imageBox() ? "screenshot" : undefined
                }}
              >
                {/* The page's image, likely cached, shows until the large one loads. */}
                <picture>
                  <source
                    media="(prefers-color-scheme: dark)"
                    srcset={screenshot().image.darkSrcset}
                  />
                  <img
                    src={screenshot().image.src}
                    srcset={screenshot().image.srcset}
                    alt=""
                    class="absolute inset-0 h-full w-full"
                  />
                </picture>
                <picture>
                  <source
                    media="(prefers-color-scheme: dark)"
                    srcset={screenshot().image.darkLargeSrcset}
                  />
                  <img
                    src={screenshot().image.largeSrc}
                    srcset={screenshot().image.largeSrcset}
                    alt={screenshot().label}
                    class={clsx(
                      "absolute inset-0 h-full w-full transition-opacity duration-200",
                      !loaded() && "opacity-0"
                    )}
                    onLoad={() => setLoaded(true)}
                  />
                </picture>
              </div>
              <div class="flex shrink-0 flex-col gap-3 border-t border-base-200 p-4 lg:w-80 lg:border-l lg:border-t-0 md:p-6">
                {/* The title as the editor's, without its level label beside the column. */}
                <div class={clsx(entryClass, "!mx-0 [&_h2]:before:!hidden")}>
                  <h2 class="mt-0 pr-8 [text-wrap:balance]">{screenshot().label}</h2>
                </div>
                {/* As the feature menus' overviews, with the line centered under the icon. */}
                <ul class="m-0 flex list-none flex-col gap-4 p-0">
                  <For each={screenshot().image.details}>
                    {(detail) => (
                      <li class="flex flex-col gap-0.5">
                        <div class="flex items-center gap-2">
                          <div class={clsx(detail.icon, "h-6 w-6 shrink-0 bg-gradient-to-tr")} />
                          <span class="text-lg font-semibold text-base-700">{detail.title}</span>
                        </div>
                        <p class="relative m-0 pl-8 leading-6 text-base-500 [text-wrap:balance]">
                          <span class="absolute inset-y-0 left-3 w-px -translate-x-1/2 bg-base-200" />
                          {withCode(detail.text)}
                        </p>
                      </li>
                    )}
                  </For>
                </ul>
                {/* As the app's dialog actions: the secondary one as an icon. */}
                <div class="mt-auto flex gap-2">
                  <Tooltip content="Try the editor" fixed>
                    <IconButton
                      icon="i-lucide:play"
                      link={links.demo}
                      aria-label="Try the editor"
                    />
                  </Tooltip>
                  <Button link={links.cloudSignUp} class="flex-1 text-center">
                    Get started free
                  </Button>
                </div>
              </div>
            </>
          )}
        </Show>
      </Dialog>
    </ShellProviders>
  );
};

export { ScreenshotDialog };
