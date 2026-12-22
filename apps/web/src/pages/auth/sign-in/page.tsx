import { useSearchParams } from "@solidjs/router";
import { Title } from "@solidjs/meta";
import { type Component, createMemo, Show } from "solid-js";
import { IconButton, Button } from "@andesine/components";
import { useNotify } from "#web/context/notifications";
import { authClient, config } from "#web/lib/api";
import {
  appendRedirectTo,
  normalizeRedirectTo,
  redirectAfterAuth,
  toCallbackURL
} from "#web/lib/navigation";
import { createMutation } from "@tanstack/solid-query";
import { getPasskeyErrorMessage } from "#web/lib/validation";

const SignInPage: Component = () => {
  const [searchParams] = useSearchParams();
  const notify = useNotify();
  const signInWithPasskeyMutation = createMutation(() => ({
    mutationFn: async () => {
      const { error } = await authClient.signIn.passkey();

      if (error) throw error;

      return true;
    }
  }));
  const signInWithSocialMutation = createMutation(() => ({
    mutationFn: async (input: { provider: "google" | "github"; callbackURL: string }) => {
      const { error } = await authClient.signIn.social({
        provider: input.provider,
        callbackURL: input.callbackURL,
        errorCallbackURL: toCallbackURL(
          appendRedirectTo("/auth/sign-in", redirectTo(), searchParams.addAccount === "true")
        )
      });

      if (error) throw error;

      return true;
    }
  }));
  const signingInWithPasskey = createMemo(() => signInWithPasskeyMutation.isPending);
  const signingInWithGoogle = createMemo(
    () =>
      signInWithSocialMutation.isPending &&
      signInWithSocialMutation.variables?.provider === "google"
  );
  const signingInWithGitHub = createMemo(
    () =>
      signInWithSocialMutation.isPending &&
      signInWithSocialMutation.variables?.provider === "github"
  );
  const redirectTo = () =>
    normalizeRedirectTo(
      Array.isArray(searchParams.redirectTo) ? searchParams.redirectTo[0] : searchParams.redirectTo
    );

  const signInWithPasskey = async () => {
    const startedAt = Date.now();

    try {
      await signInWithPasskeyMutation.mutateAsync();

      await redirectAfterAuth(redirectTo());
    } catch (error) {
      notify({
        type: "error",
        text: getPasskeyErrorMessage(error, "sign-in", Date.now() - startedAt)
      });
    }
  };
  const signInWithProvider = async (provider: "google" | "github") => {
    try {
      await signInWithSocialMutation.mutateAsync({
        provider,
        callbackURL: toCallbackURL(redirectTo())
      });
    } catch {
      notify({
        type: "error",
        text: `${provider === "google" ? "Google" : "GitHub"} sign-in failed`
      });
    }
  };

  return (
    <div class="flex flex-col gap-4">
      <Title>Sign in | Andesine</Title>
      <div>
        <span class="text-2xl font-semibold">Welcome back!</span>
        <div class="text-base-400 leading-5 text-sm">
          Use one of the methods below, or
          <br />
          <Button
            variant="link"
            class="px-0"
            link={appendRedirectTo(
              "/auth/email?mode=sign-in",
              redirectTo(),
              searchParams.addAccount === "true"
            )}
          >
            continue with email
          </Button>
        </div>
      </div>
      <Show when={searchParams.error}>
        <div role="alert" class="text-sm text-red-500">
          Sign-in wasn't completed. Try again or use another method.
        </div>
      </Show>
      <div class="flex flex-col gap-2.5">
        <Show when={config.PUBLIC_GOOGLE_AUTH_ENABLED}>
          <IconButton
            icon="i-devicon:google"
            class="w-full gap-1"
            iconProps={{ class: "h-5.5 w-5.5" }}
            text="base"
            size="medium"
            label={signingInWithGoogle() ? "Continuing with Google..." : "Continue with Google"}
            disabled={signingInWithGoogle() || signingInWithGitHub()}
            onClick={() => {
              void signInWithProvider("google");
            }}
          />
        </Show>
        <Show when={config.PUBLIC_GITHUB_AUTH_ENABLED}>
          <IconButton
            icon="i-mdi:github"
            class="w-full"
            iconProps={{ class: "text-base-1000" }}
            text="base"
            size="medium"
            label={signingInWithGitHub() ? "Continuing with GitHub..." : "Continue with GitHub"}
            disabled={signingInWithGoogle() || signingInWithGitHub()}
            onClick={() => {
              void signInWithProvider("github");
            }}
          />
        </Show>
        <Show when={config.PUBLIC_GOOGLE_AUTH_ENABLED || config.PUBLIC_GITHUB_AUTH_ENABLED}>
          <div class="flex items-center justify-start gap-2 text-base-400 text-xs">
            <div class="h-px flex-1 bg-base-200"></div>
            Or sign in with
            <div class="h-px flex-1 bg-base-200"></div>
          </div>
        </Show>
        <IconButton
          icon="i-lucide:fingerprint"
          class="w-full gap-1"
          iconProps={{ class: "h-5 w-5 text-base-400" }}
          text="base"
          size="medium"
          label="Passkey"
          onClick={signInWithPasskey}
          disabled={signingInWithPasskey() || signingInWithGoogle() || signingInWithGitHub()}
        />
      </div>
      <div class="flex flex-col items-start justify-center w-full transform -bottom-16 text-sm text-base-400">
        <span>Don't have an account?</span>
        <IconButton
          icon="i-lucide:arrow-right"
          iconProps={{ class: "h-4 w-4" }}
          variant="link"
          link={appendRedirectTo("/auth/sign-up", redirectTo(), searchParams.addAccount === "true")}
          label={() => <span>Sign up</span>}
          class="flex-row-reverse gap-1 inline-flex font-medium px-0 -mt-1"
        ></IconButton>
      </div>
    </div>
  );
};

export default SignInPage;
