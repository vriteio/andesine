import {
  APP_URL,
  authClient,
  checkSession,
  GITHUB_ENABLED,
  GOOGLE_ENABLED,
  redirectAfterAuth,
  takeProviderError
} from "./auth";
import { clearDrafts, setDiscardOnSignIn } from "./drafts";
import { captureEvent } from "../shared/analytics";
import { getPasskeyErrorMessage, validateEmail } from "@andesine/web/landing";
import { notify } from "./notifications";
import { links } from "../../links";
import { Button, Dialog, IconButton, Input, OTPInput, Tooltip } from "@andesine/components";
import {
  type Component,
  createEffect,
  createSignal,
  type JSX,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch
} from "solid-js";

interface AccountSwitchProps {
  question: string;
  label: string;
  onClick(): void;
}

type Provider = "google" | "github";
type Mode = "sign-up" | "sign-in";
type View = "methods" | "email" | "otp";
type Action = Provider | "passkey" | "email" | "otp" | "resend";

// As `OTP_RESEND_DELAY` in `apps/web/src/pages/auth/email/page.tsx`.
const OTP_RESEND_DELAY = 20;
const [opened, setOpened] = createSignal(false);
const [mode, setMode] = createSignal<Mode>("sign-up");
const [view, setView] = createSignal<View>("methods");
// Signed-in users go back to the app.
const openAuth = async (next: Mode): Promise<void> => {
  if (await checkSession()) return redirectAfterAuth();

  setMode(next);
  setView("methods");
  setOpened(true);
  captureEvent("auth_dialog_opened", { mode: next });
};
const openSignUp = (): Promise<void> => openAuth("sign-up");
const openSignIn = (): Promise<void> => openAuth("sign-in");

// The app's "Already have an account?" links, switching the dialog's mode.
const AccountSwitch: Component<AccountSwitchProps> = (props) => (
  <div class="flex w-full flex-col items-start justify-center text-sm text-gray-400">
    <span>{props.question}</span>
    <IconButton
      icon="i-lucide:arrow-right"
      variant="link"
      label={() => <span>{props.label}</span>}
      iconProps={{ class: "w-4 h-4" }}
      class="-mt-1 inline-flex flex-row-reverse gap-1 px-0 font-medium"
      onClick={() => props.onClick()}
    />
  </div>
);
// Copies the app's auth pages in `apps/web/src/pages/auth`: sign-up, sign-in and email with a one-time code.
const SignUpDialog: Component = () => {
  const [email, setEmail] = createSignal("");
  const [otp, setOTP] = createSignal("");
  const [pending, setPending] = createSignal<Action | null>(null);
  const [error, setError] = createSignal("");
  const [resendSeconds, setResendSeconds] = createSignal(0);

  let resendInterval = 0;

  const signingUp = (): boolean => mode() === "sign-up";
  const switchMode = (): void => {
    setMode(signingUp() ? "sign-in" : "sign-up");
    setView("methods");
    setError("");
  };
  const showView = (next: View): void => {
    setView(next);
    setError("");
  };
  // Runs an auth request; the page leaves on success, so only failures reset the state.
  const run = async (
    action: Action,
    task: () => Promise<unknown>,
    failure: string | ((error: unknown) => string)
  ) => {
    if (pending()) return;

    setPending(action);
    setError("");
    if (action !== "resend") captureEvent("auth_started", { method: action, mode: mode() });

    try {
      await task();
    } catch (error) {
      setError(typeof failure === "string" ? failure : failure(error));
    }

    setPending(null);
  };
  const throttleResend = (): void => {
    clearInterval(resendInterval);
    setResendSeconds(OTP_RESEND_DELAY);
    resendInterval = window.setInterval(() => {
      setResendSeconds((seconds) => seconds - 1);

      if (resendSeconds() === 0) clearInterval(resendInterval);
    }, 1_000);
  };
  const signInWithProvider = (provider: Provider): Promise<void> => {
    const name = provider === "google" ? "Google" : "GitHub";

    return run(
      provider,
      async () => {
        const result = await authClient.signIn.social({
          provider,
          callbackURL: `${APP_URL}/`,
          errorCallbackURL: location.href
        });

        if (result.error) throw result.error;

        // The page is leaving for the provider; the app drops the drafts once signed in.
        setDiscardOnSignIn(!signingUp());
      },
      `${name} ${signingUp() ? "sign-up" : "sign-in"} failed`
    );
  };
  const signInWithPasskey = (): Promise<void> => {
    const startedAt = Date.now();

    return run(
      "passkey",
      async () => {
        const result = await authClient.signIn.passkey();

        if (result?.error) throw result.error;

        clearDrafts();
        await redirectAfterAuth();
      },
      (error) => getPasskeyErrorMessage(error, "sign-in", Date.now() - startedAt)
    );
  };
  // Sign-up sends a sign-in code, which creates the account; sign-in only verifies the email.
  const sendOTP = async (): Promise<void> => {
    const type = signingUp() ? "sign-in" : "email-verification";
    const result = await authClient.emailOtp.sendVerificationOtp({ email: email(), type });

    if (result.error) throw result.error;

    throttleResend();
  };
  const continueWithEmail = (): Promise<void> | undefined => {
    if (!validateEmail(email())) return;

    return run(
      "email",
      async () => {
        await sendOTP();
        setOTP("");
        setView("otp");
      },
      "Couldn't continue with email"
    );
  };
  const verifyOTP = (): Promise<void> | undefined => {
    if (otp().length !== 6) return;

    return run(
      "otp",
      async () => {
        const input = { email: email(), otp: otp() };
        const result = signingUp()
          ? await authClient.signIn.emailOtp(input)
          : await authClient.emailOtp.verifyEmail(input);

        if (result.error) throw result.error;

        if (!signingUp()) clearDrafts();

        await redirectAfterAuth();
      },
      "Couldn't verify email"
    );
  };
  const resendOTP = (): Promise<void> | undefined => {
    if (resendSeconds() > 0) return;

    return run("resend", sendOTP, "Couldn't resend code");
  };
  const socialButton = (provider: Provider, icon: string, iconClass: string): JSX.Element => {
    const name = provider === "google" ? "Google" : "GitHub";

    return (
      <IconButton
        icon={icon}
        class="w-full gap-1"
        iconProps={{ class: iconClass }}
        text="base"
        size="medium"
        label={pending() === provider ? `Continuing with ${name}...` : `Continue with ${name}`}
        disabled={Boolean(pending())}
        onClick={() => {
          void signInWithProvider(provider);
        }}
      />
    );
  };

  createEffect(() => {
    if (otp().length === 6) void verifyOTP();
  });
  // The pages' sign-up links open the dialog; without JavaScript, they open the app's page.
  onMount(() => {
    // The dialog's state outlives the page, as its legal links stay in the site.
    const close = (): void => {
      setOpened(false);
    };
    const openFromLink = (event: MouseEvent): void => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const isPlainClick = !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

      if (link?.getAttribute("href") !== links.cloudSignUp || !isPlainClick) return;

      event.preventDefault();
      void openSignUp();
    };

    if (takeProviderError()) notify({ type: "info", text: "Sign-in didn't complete" });

    // Capturing runs before the view transition router follows the link.
    document.addEventListener("click", openFromLink, true);
    document.addEventListener("astro:before-swap", close);
    onCleanup(() => {
      document.removeEventListener("click", openFromLink, true);
      document.removeEventListener("astro:before-swap", close);
    });
  });
  onCleanup(() => clearInterval(resendInterval));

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
        <Switch>
          <Match when={view() === "methods"}>
            <div>
              <span class="text-2xl font-semibold">
                {signingUp() ? "Welcome!" : "Welcome back!"}
              </span>
              <Show
                when={signingUp()}
                fallback={
                  <div class="text-sm leading-5 text-gray-400">
                    Use one of the methods below, or
                    <br />
                    <Button variant="link" class="p-0" onClick={() => showView("email")}>
                      continue with email
                    </Button>
                  </div>
                }
              >
                <div class="text-sm leading-5 text-gray-400">
                  By registering you agree to our{" "}
                  <Button link={links.legal.privacy} variant="link" class="px-0">
                    privacy policy
                  </Button>{" "}
                  and{" "}
                  <Button link={links.legal.terms} variant="link" class="px-0">
                    terms of service
                  </Button>
                  .
                </div>
              </Show>
            </div>
            <div class="flex flex-col gap-2.5">
              <Show when={GOOGLE_ENABLED}>
                {socialButton("google", "i-devicon:google", "h-5.5 w-5.5")}
              </Show>
              <Show when={GITHUB_ENABLED}>
                {socialButton("github", "i-mdi:github", "text-black")}
              </Show>
              <Show when={GOOGLE_ENABLED || GITHUB_ENABLED}>
                <div class="flex items-center justify-start gap-2 text-xs text-gray-400">
                  <div class="h-px flex-1 bg-gray-200" />
                  Or {signingUp() ? "sign up" : "sign in"} with
                  <div class="h-px flex-1 bg-gray-200" />
                </div>
              </Show>
              <Show
                when={signingUp()}
                fallback={
                  <IconButton
                    label="Passkey"
                    class="w-full gap-1"
                    text="base"
                    size="medium"
                    iconProps={{ class: "h-5 w-5 text-gray-400" }}
                    icon="i-lucide:fingerprint"
                    disabled={Boolean(pending())}
                    onClick={() => {
                      void signInWithPasskey();
                    }}
                  />
                }
              >
                <IconButton
                  label="Email"
                  class="w-full gap-1"
                  text="base"
                  size="medium"
                  iconProps={{ class: "h-5.5 w-5.5 text-gray-400" }}
                  icon="i-fluent:mail-16-filled"
                  onClick={() => showView("email")}
                />
              </Show>
            </div>
          </Match>
          <Match when={view() === "email"}>
            <div>
              <span class="text-2xl font-semibold">
                {signingUp() ? "Welcome!" : "Welcome back!"}
              </span>
              <div class="text-sm leading-5 text-gray-400">
                Provide your email to continue, or <br />
                <Button variant="link" class="p-0" onClick={() => showView("methods")}>
                  {signingUp() ? "sign up with other methods" : "sign in with other methods"}
                </Button>
              </div>
            </div>
            <Input
              size="medium"
              type="email"
              placeholder="name@email.com"
              autocomplete="email"
              value={email()}
              setValue={setEmail}
              onEnter={continueWithEmail}
              labelWrapperClass="flex"
              slotWrapperClass="gap-1.5"
              slot={() => (
                <Tooltip content="Continue">
                  <IconButton
                    aria-label="Continue"
                    disabled={!validateEmail(email()) || Boolean(pending())}
                    icon="i-lucide:arrow-right"
                    variant="primary"
                    size="medium"
                    onClick={continueWithEmail}
                  />
                </Tooltip>
              )}
            />
          </Match>
          <Match when={view() === "otp"}>
            <div>
              <span class="text-2xl font-semibold">Almost there!</span>
              <div class="text-sm leading-5 text-gray-400">
                {signingUp()
                  ? "To complete registration, enter the code sent to:"
                  : "To verify your sign request, enter the code sent to:"}
                <br />
                <IconButton
                  variant="link"
                  class="-mt-1 inline-flex flex-row-reverse gap-1 px-0"
                  icon="i-lucide:pencil"
                  label={() => <span>{email()}</span>}
                  iconProps={{ class: "h-4 w-4" }}
                  onClick={() => showView("email")}
                />
              </div>
            </div>
            <div class="flex flex-col gap-2.5">
              <OTPInput
                value={otp()}
                setValue={setOTP}
                onEnter={verifyOTP}
                color="contrast"
                variant="outlined"
              />
              <Button
                loading={pending() === "otp"}
                size="medium"
                disabled={otp().length !== 6}
                class="mt-1 w-full"
                onClick={verifyOTP}
              >
                Continue
              </Button>
            </div>
          </Match>
        </Switch>
        <Show when={error()}>
          <p class="text-sm text-red-500">{error()}</p>
        </Show>
        <Show
          when={view() !== "otp"}
          fallback={
            <div class="flex w-full flex-col items-start justify-center text-sm text-gray-400">
              <span>Didn't receive the code?</span>
              <IconButton
                icon="i-lucide:rotate-cw"
                iconProps={{ class: "w-3.5 h-3.5" }}
                variant="link"
                label={() => (
                  <span>{resendSeconds() > 0 ? `Resend in ${resendSeconds()}s` : "Resend"}</span>
                )}
                loading={pending() === "resend"}
                disabled={Boolean(pending()) || resendSeconds() > 0}
                onClick={resendOTP}
                class="-mt-1 inline-flex flex-row-reverse gap-1 px-0 font-medium"
              />
            </div>
          }
        >
          <AccountSwitch
            question={signingUp() ? "Already have an account?" : "Don't have an account?"}
            label={signingUp() ? "Sign in" : "Sign up"}
            onClick={switchMode}
          />
        </Show>
      </div>
    </Dialog>
  );
};

export { openSignIn, openSignUp, SignUpDialog };
