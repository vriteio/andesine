import { links } from "../../links";
import { Button, Dialog, IconButton } from "@andesine/components";
import { type Component, createSignal, Show } from "solid-js";

type Provider = "google" | "github";

const HTTP_PROTOCOL = import.meta.env.PUBLIC_SECURE === "true" ? "https" : "http";
const API_HOST = import.meta.env.PUBLIC_API_HOST;
const GOOGLE_ENABLED = Boolean(API_HOST) && import.meta.env.PUBLIC_GOOGLE_AUTH_ENABLED === "true";
const GITHUB_ENABLED = Boolean(API_HOST) && import.meta.env.PUBLIC_GITHUB_AUTH_ENABLED === "true";
const [opened, setOpened] = createSignal(false);
const openSignUp = (): void => {
  setOpened(true);
};

// Copies the app's sign-up page: `apps/web/src/pages/auth/sign-up/page.tsx`.
const SignUpDialog: Component = () => {
  const [pending, setPending] = createSignal<Provider | null>(null);
  const [failed, setFailed] = createSignal(false);

  // As `authClient.signIn.social()` in the app; the app shares the landing page's origin.
  const signUp = async (provider: Provider): Promise<void> => {
    setPending(provider);
    setFailed(false);

    try {
      const response = await fetch(`${HTTP_PROTOCOL}://${API_HOST}/auth/sign-in/social`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, callbackURL: `${location.origin}/` })
      });
      const { url } = await response.json();

      location.assign(url);
    } catch {
      setPending(null);
      setFailed(true);
    }
  };

  return (
    <Dialog opened={opened()} onOverlayClick={() => setOpened(false)} size="small">
      <div class="relative flex flex-col gap-4">
        <IconButton
          aria-label="Close"
          icon="i-lucide:x"
          variant="ghost"
          class="absolute -right-1 -top-1"
          onClick={() => setOpened(false)}
        />
        <div>
          <span class="text-2xl font-semibold">Welcome!</span>
          <div class="text-sm leading-5 text-gray-400">
            Sign up to use this in your own workspace. By registering you agree to our{" "}
            <Button link={links.legal.privacy} variant="link" class="px-0">
              privacy policy
            </Button>{" "}
            and{" "}
            <Button link={links.legal.terms} variant="link" class="px-0">
              terms of service
            </Button>
            .
          </div>
        </div>
        <div class="flex flex-col gap-2.5">
          <Show when={GOOGLE_ENABLED}>
            <IconButton
              icon="i-devicon:google"
              class="w-full gap-1"
              iconProps={{ class: "h-5.5 w-5.5" }}
              text="base"
              size="medium"
              label={pending() === "google" ? "Continuing with Google..." : "Continue with Google"}
              disabled={Boolean(pending())}
              onClick={() => {
                void signUp("google");
              }}
            />
          </Show>
          <Show when={GITHUB_ENABLED}>
            <IconButton
              icon="i-mdi:github"
              class="w-full gap-1"
              iconProps={{ class: "text-black" }}
              text="base"
              size="medium"
              label={pending() === "github" ? "Continuing with GitHub..." : "Continue with GitHub"}
              disabled={Boolean(pending())}
              onClick={() => {
                void signUp("github");
              }}
            />
          </Show>
          <Show when={GOOGLE_ENABLED || GITHUB_ENABLED}>
            <div class="flex items-center justify-start gap-2 text-xs text-gray-400">
              <div class="h-px flex-1 bg-gray-200" />
              Or sign up with
              <div class="h-px flex-1 bg-gray-200" />
            </div>
          </Show>
          <IconButton
            label="Email"
            class="w-full gap-1"
            text="base"
            size="medium"
            iconProps={{ class: "h-5.5 w-5.5 text-gray-400" }}
            icon="i-fluent:mail-16-filled"
            link="/auth/email?mode=sign-up"
          />
          <Show when={failed()}>
            <p class="text-sm text-red-500">Sign-up failed. Try again, or use your email.</p>
          </Show>
        </div>
        <div class="flex w-full flex-col items-start justify-center text-sm text-gray-400">
          <span>Already have an account?</span>
          <IconButton
            icon="i-lucide:arrow-right"
            variant="link"
            link={links.cloudApp}
            label={() => <span>Sign in</span>}
            iconProps={{ class: "w-4 h-4" }}
            class="-mt-1 inline-flex flex-row-reverse gap-1 px-0 font-medium"
          />
        </div>
      </div>
    </Dialog>
  );
};

export { openSignUp, SignUpDialog };
