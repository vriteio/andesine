import { schema } from "@andesine/server/database";
import { Asset } from "#backend/services/assets";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { emailOTP, multiSession } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { MAX_BROWSER_ACCOUNTS } from "@andesine/contracts/limits";
import { toUserID, toUUID, toWorkspaceID } from "@andesine/contracts/primitives";
import { themeType, userType } from "@andesine/contracts/entities";
import { db } from "./postgres";
import { config } from "#backend/lib/config";
import { sendEmail } from "./email";
import { Workspaces } from "#backend/services/workspaces";
import { incrementWithExpiry, redis } from "./redis";
import { createOTPToken, RATE_LIMITS } from "#backend/lib/security";
import { add } from "date-fns";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { createOAuthPlugins, OAUTH_DISABLED_PATHS } from "#backend/lib/auth/oauth";
import { Auth } from "#backend/services/auth";
import { capture } from "#backend/lib/analytics";

interface AuthHookContext {
  path?: string;
  params?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
}

const OTP_EXPIRY_SECONDS = 300;
const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

// Sign-ups also create a session; their requests don't count as sign-ins.
const signUpContexts = new WeakSet<object>();

const getAuthMethod = (context: AuthHookContext | null): string | undefined => {
  const path = context?.path ?? "";
  const provider = context?.body?.provider;

  if (path === "/callback/:id") return context?.params?.id;
  if (path === "/sign-in/social" && typeof provider === "string") return provider;
  if (path.startsWith("/passkey/")) return "passkey";

  return path.includes("email-otp") ? "email" : path || undefined;
};

const getSocialProvider = (clientId?: string, clientSecret?: string) => {
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
};
const auth = betterAuth({
  appName: "Andesine",
  baseURL: config.PUBLIC_API_URL,
  secret: config.SECRET,
  basePath: "/auth",
  disabledPaths: [
    ...OAUTH_DISABLED_PATHS,
    // Email + password (authentication is entirely passwordless, so these are unsupported)
    "/sign-up/email",
    "/sign-in/email",
    "/request-password-reset",
    "/reset-password/:token",
    "/reset-password",
    "/email-otp/request-password-reset",
    "/forget-password/email-otp",
    "/email-otp/reset-password",
    // Password management (to be implemented in the future)
    "/verify-password",
    "/change-password",
    // Account email changes (to be implemented in the future)
    "/change-email",
    "/email-otp/request-email-change",
    "/email-otp/change-email"
  ],
  onAPIError: { errorURL: `${config.PUBLIC_APP_URL}/auth/sign-in` },
  logger: { level: config.NODE_ENV === "production" ? "error" : "debug" },
  rateLimit: {
    enabled: true,
    storage: "secondary-storage",
    ...RATE_LIMITS.authentication,
    customRules: {
      "/get-session": false,
      "/sign-in/*": RATE_LIMITS.signIn,
      "/device/code": RATE_LIMITS.oauthDevice,
      "/device": RATE_LIMITS.oauthDevice,
      "/device/approve": RATE_LIMITS.oauthDevice,
      "/device/deny": RATE_LIMITS.oauthDevice,
      "/oauth2/token": RATE_LIMITS.oauthToken,
      "/oauth2/register": RATE_LIMITS.oauthRegistration,
      "/email-otp/*": RATE_LIMITS.otp
    }
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
    transaction: true
  }),
  trustedOrigins: [...config.APP_ORIGINS, config.PUBLIC_API_URL],
  advanced: {
    database: {
      generateId: "uuid"
    },
    ipAddress: {
      ipAddressHeaders: ["x-client-ip"]
    },
    ...(config.PUBLIC_COOKIE_DOMAIN && {
      crossSubDomainCookies: {
        enabled: true,
        domain: config.PUBLIC_COOKIE_DOMAIN
      }
    })
  },
  secondaryStorage: {
    get: async (key) => {
      return await redis.get(`auth:${key}`);
    },
    set: async (key, value, ttl) => {
      if (ttl) {
        await redis.set(`auth:${key}`, value, { EX: ttl });
      } else {
        await redis.set(`auth:${key}`, value);
      }
    },
    delete: async (key) => {
      await redis.del(`auth:${key}`);
    },
    getAndDelete: async (key) => {
      return await redis.getDel(`auth:${key}`);
    },
    increment: async (key, ttl) => {
      const result = await incrementWithExpiry(redis, `auth:${key}`, ttl);

      return result.count;
    }
  },
  session: {
    storeSessionInDatabase: true
  },
  verification: {
    storeInDatabase: true
  },
  socialProviders: {
    google: getSocialProvider(config.GOOGLE_CLIENT_ID, config.GOOGLE_CLIENT_SECRET),
    github: getSocialProvider(config.GITHUB_CLIENT_ID, config.GITHUB_CLIENT_SECRET)
  },
  user: {
    additionalFields: {
      currentWorkspaceID: {
        type: "string",
        required: false,
        transform: {
          input: (value) => {
            if (!value) return null;

            return toUUID(value as string) as unknown as string;
          },
          output: (value) => {
            if (!value) return null;

            return toWorkspaceID(value as string);
          }
        }
      },
      theme: {
        type: [...themeType.options],
        required: false,
        defaultValue: "auto",
        validator: { input: themeType }
      },
      textSuggestions: {
        type: "boolean",
        required: false,
        defaultValue: true,
        validator: { input: userType.shape.textSuggestions }
      }
    }
  },
  hooks: {
    // The web app reads the theme cookie before the first paint; signed-out pages follow the OS.
    after: createAuthMiddleware(async (context) => {
      const { authCookies, newSession } = context.context;
      const attributes = { ...authCookies.sessionToken.attributes, httpOnly: false };

      if (newSession) {
        context.setCookie("theme", newSession.user.theme, {
          ...attributes,
          maxAge: THEME_COOKIE_MAX_AGE
        });

        const { token } = newSession.session;
        const deviceCookie = `${authCookies.sessionToken.name}_multi-${token.toLowerCase()}`;

        // The multi-session plugin only creates this cookie, so it would expire before the session's.
        if (context.getCookie(deviceCookie)) {
          await context.setSignedCookie(
            deviceCookie,
            token,
            context.context.secret,
            authCookies.sessionToken.attributes
          );
        }
      } else if (context.path === "/sign-out") {
        context.setCookie("theme", "", { ...attributes, maxAge: 0 });
      }
    })
  },
  databaseHooks: {
    user: {
      delete: {
        before: async (user) => {
          await Asset.Profile.deleteUser({ userID: toUserID(user.id) });
        }
      },
      create: {
        before: async (user) => {
          // An unverified provider email would let a later email sign-in inherit the provider link.
          if (!user.emailVerified) return false;

          // Ensure the name is at most 320 chars
          const name = (user.name || user.email.split("@")[0]).slice(0, 320);

          return {
            data: {
              ...user,
              name
            }
          };
        },
        after: async (user, context) => {
          if (context) signUpContexts.add(context);

          capture("user_signed_up", {
            userID: toUserID(user.id),
            properties: { method: getAuthMethod(context) },
            personProperties: { email: user.email }
          });

          try {
            const defaultWorkspaceName = `${user.name} (Personal Workspace)`;
            const workspaceName =
              defaultWorkspaceName.length > 50 ? "Personal Workspace" : defaultWorkspaceName;
            const workspace = await Workspaces.create({
              name: workspaceName,
              userID: toUserID(user.id)
            });

            // Update the user's currentWorkspaceID to the newly created workspace before returning the user object
            await context?.context.internalAdapter.updateUser(user.id, {
              currentWorkspaceID: toUUID(workspace.id)
            });
          } catch (error) {
            console.error("Failed to provision workspace", {
              userID: user.id,
              error
            });
          }
        }
      }
    },
    session: {
      create: {
        after: async (session, context) => {
          if (context && signUpContexts.has(context)) return;

          capture("user_signed_in", {
            userID: toUserID(session.userId),
            properties: { method: getAuthMethod(context) }
          });
        }
      }
    }
  },
  emailVerification: { autoSignInAfterVerification: true },
  plugins: [
    ...createOAuthPlugins({
      apiURL: config.PUBLIC_API_URL,
      appURL: config.PUBLIC_APP_URL,
      // Read when called: services/auth imports this module, so Auth isn't ready at load time.
      prepareMCPResource: (input) => Auth.OAuth.prepareMCPResource(input),
      consentWorkspace: {
        select: (input) => {
          return Auth.OAuth.selectConsentWorkspace({ ...input, userID: toUserID(input.userID) });
        },
        get: (sessionID) => Auth.OAuth.getConsentWorkspace(sessionID),
        clear: (sessionID) => Auth.OAuth.clearConsentWorkspace(sessionID)
      }
    }),
    {
      id: "andesine-oauth-client",
      init: async (): Promise<void> => {
        await Auth.OAuth.provision();
      }
    },
    emailOTP({
      async sendVerificationOTP({ email, otp, type }, ctx) {
        if (type === "forget-password" || type === "change-email") {
          throw APIError.fromStatus("BAD_REQUEST", { message: "Unsupported OTP type" });
        }

        const headers = ctx?.headers || ctx?.request?.headers;
        const sessionVerification = headers?.get("x-session-verification") === "true";
        const sessionVerificationCallback = headers?.get("x-session-verification-callback");
        const otpToken = createOTPToken({
          email,
          otp,
          type,
          expiresAt: add(new Date(), { seconds: OTP_EXPIRY_SECONDS })
        });

        if (sessionVerification) {
          const query = new URLSearchParams({
            mode: "sign-in",
            token: otpToken,
            addAccount: "true",
            redirectTo: sessionVerificationCallback || "/"
          });

          // Avoid await to prevent timing attacks
          void sendEmail(email, "session-verification", {
            code: otp,
            link: `${config.PUBLIC_APP_URL}/auth/email?${query}`
          });

          return;
        }

        // Avoid await to prevent timing attacks
        await sendEmail(email, "verification-otp", {
          code: otp,
          type,
          link: `${config.PUBLIC_APP_URL}/auth/email?mode=${type === "email-verification" ? "sign-in" : "sign-up"}&token=${otpToken}`
        });
      },
      storeOTP: "hashed",
      otpLength: 6,
      expiresIn: OTP_EXPIRY_SECONDS,
      disableSignUp: false,
      rateLimit: RATE_LIMITS.otp
    }),
    passkey({
      rpName: "Andesine",
      rpID: config.PASSKEY_RP_ID ?? new URL(config.PUBLIC_APP_URL).hostname,
      origin: config.PASSKEY_ORIGIN ?? config.APP_ORIGINS
    }),
    multiSession({ maximumSessions: MAX_BROWSER_ACCOUNTS })
  ]
});

export { auth };
export type { auth as Auth };
