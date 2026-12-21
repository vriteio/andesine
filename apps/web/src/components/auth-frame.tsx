import {
  AnimatedGradientCard,
  createRef,
  DotsBackground,
  Logo,
  ScrollShadow
} from "@andesine/components";
import { type ParentComponent } from "solid-js";
import { NoHydration } from "solid-js/web";

const tips = [
  "You're one invite away from collaborating with your team in real-time across your entire workspace.",
  "You can use a Passkey to sign in with one click, no password or email code required.",
  "You can work with multiple teams across different workspaces and accounts, easily switching between them.",
  "You can structure your content the way you like with nested collections and some drag and drop."
];
const AuthFrame: ParentComponent = (props) => {
  const [scrollableContainerRef, setScrollableContainerRef] = createRef<HTMLElement | null>(null);

  return (
    <div class="flex flex-row h-full w-full">
      <DotsBackground class="absolute hidden md:block mask-edge-fading-16" />
      <Logo class="top-4 left-4 absolute" />
      <div class="flex-1 flex min-w-0 min-h-0 mt-14 lg:mt-0">
        <div class="p-4 lg:p-24 relative m-auto flex flex-col min-w-0 max-h-full">
          <div class="absolute h-full w-full top-0 left-0 md:mask-edge-fading-4 lg:mask-edge-fading-24 bg-base-50 md:bg-base-100 rounded-2xl" />
          <div class="relative flex flex-col min-h-0 max-w-[calc(100%+1.5rem)] -mx-3">
            <div class="pointer-events-none absolute inset-y-0 left-0 right-3 overflow-hidden">
              <ScrollShadow color="card" scrollableContainerRef={scrollableContainerRef} />
            </div>
            <div
              ref={setScrollableContainerRef}
              class="flex flex-col min-h-0 px-3 media-mouse:data-[overflowing]:pr-0 overflow-y-auto scrollbar-card scrollbar-hover"
            >
              <div class="flex flex-col w-80 max-w-full">{props.children}</div>
            </div>
          </div>
        </div>
      </div>
      <div class="hidden lg:block flex-1 p-3 max-w-5/12">
        <AnimatedGradientCard class="h-full w-full rounded-2xl shadow-md shadow-tertiary/25">
          <div class="flex flex-col items-center text-center max-w-xl relative p-4">
            <div class="rounded-md font-medium px-1.5 bg-base-100 bg-opacity-30 backdrop-blur-md border-base-0 absolute -top-8">
              Did you know?
            </div>
            <div class="relative w-full">
              <div class="text-2xl">
                <NoHydration>{tips[Math.floor(Math.random() * tips.length)]}</NoHydration>
              </div>
            </div>
          </div>
        </AnimatedGradientCard>
      </div>
    </div>
  );
};

export { AuthFrame };
