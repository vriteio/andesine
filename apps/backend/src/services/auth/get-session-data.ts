import { auth, db } from "#backend/lib/adapters";
import { memberships } from "@andesine/server/database";
import { toUserID, toUUID } from "@andesine/contracts/primitives";
import { Billing } from "#backend/services/billing";
import { emitMembershipEvent } from "#backend/events";
import { and, eq, isNotNull } from "drizzle-orm";
import { getUserAuthorization, type SessionData } from "#backend/lib/policy";
import { resolveUserAuthorization } from "#backend/lib/auth/user-authorization";
import { getEffectivePlan } from "#backend/lib/billing";
import { loadGuestPolicy } from "#backend/lib/guests";
import { loadMemberDetails } from "@andesine/server/data";
import { ORPCError } from "@orpc/server";
import { getAssistantSessionData } from "./get-assistant-session-data";
import { getExtensionSessionData, isExtensionToken } from "./get-extension-session-data";
import { getVisitorSessionData } from "./get-visitor-session-data";
import { getKeySessionData } from "./get-key-session-data";
import { isAssistantToken } from "#backend/lib/assistant/runs/active-runs";
import { isVisitorToken } from "#backend/lib/shares";
import { OAuth } from "./oauth";

interface GetSessionDataInput {
  headers: Headers;
  requireWorkspace?: boolean;
  /** A check that isn't the user's own activity; it doesn't reactivate guests either. */
  passive?: boolean;
}

const toActiveSession = (data: SessionData): SessionData => {
  const { deactivated: _, ...active } = getUserAuthorization(data)!;

  return { ...data, [data.type]: active };
};
/** Reactivates a returning guest, or refuses them when an admin has to restore access. */
const resolveDeactivatedGuest = async (data: SessionData): Promise<SessionData> => {
  const user = getUserAuthorization(data)!;
  const memberUUID = toUUID(user.memberID);
  const policy = await loadGuestPolicy(db, data.workspaceID);
  const [reactivated] =
    policy.reactivation === "automatic"
      ? await db
          .update(memberships)
          .set({ deactivatedAt: null, accessRequestedAt: null, lastActiveAt: new Date() })
          .where(
            and(
              eq(memberships.id, memberUUID),
              isNotNull(memberships.deactivatedAt),
              eq(memberships.deactivatedManually, false)
            )
          )
          .returning({ id: memberships.id })
      : [];

  if (!reactivated) {
    const [membership] = await db
      .select({
        deactivatedAt: memberships.deactivatedAt,
        accessRequestedAt: memberships.accessRequestedAt
      })
      .from(memberships)
      .where(eq(memberships.id, memberUUID));

    const reactivatedElsewhere = membership && !membership.deactivatedAt;

    if (reactivatedElsewhere) return toActiveSession(data);

    throw new ORPCError("GUEST_ACCESS_PAUSED", {
      status: 403,
      message: "Your guest access to this workspace is paused",
      data: {
        workspaceID: data.workspaceID,
        accessRequested: Boolean(membership?.accessRequestedAt),
        hints: ["Ask a workspace manager to restore your access."]
      }
    });
  }

  // The guest is active even when Stripe fails; the next seat change bills them.
  await Billing.updateSeats({ workspaceID: data.workspaceID }).catch((error: unknown) => {
    console.error("Failed to update guest seats on reactivation", { error });
  });
  const member = await loadMemberDetails(db, {
    workspaceID: data.workspaceID,
    membershipID: user.memberID
  });

  // Sessions resolve outside routers, so the reactivation's event is sent here.
  if (member) emitMembershipEvent(data.workspaceID, { action: "membership:update", data: member });

  return toActiveSession(data);
};
const getSessionData = async (input: GetSessionDataInput): Promise<SessionData> => {
  const authorization = input.headers.get("authorization");
  let data: SessionData;

  if (authorization !== null) {
    const token = /^Bearer\s+(\S+)$/i.exec(authorization)?.[1];

    if (!token) throw new ORPCError("UNAUTHORIZED");

    if (token.startsWith("and_at_")) {
      data = await OAuth.getSessionData({ ...input, token });
    } else if (isVisitorToken(token)) {
      data = await getVisitorSessionData(token);
    } else if (isAssistantToken(token)) {
      data = await getAssistantSessionData(token);
    } else if (isExtensionToken(token)) {
      data = await getExtensionSessionData(token);
    } else {
      data = await getKeySessionData(token);
    }
  } else {
    // Only /auth/get-session renews sessions, as API responses can't return the renewed cookie.
    const result = await auth.api.getSession({
      headers: input.headers,
      query: { disableRefresh: true }
    });

    if (!result?.session) throw new ORPCError("UNAUTHORIZED");

    data = await resolveUserAuthorization({
      ...input,
      userID: toUserID(result.session.userId),
      type: "session"
    });

    // Set by the web host for extension requests; it can only narrow access.
    if (input.headers.get("x-hide-restricted-collections") === "true") {
      data = { ...data, hideRestricted: true };
    }
  }

  const subscriptionPlan = getEffectivePlan(data.subscriptionPlan);
  const user = getUserAuthorization(data);

  if (data.workspaceID && user && !user.admin && subscriptionPlan !== "pro") {
    throw new ORPCError("FORBIDDEN", {
      message: "This workspace is only available to admins while it is on the Free plan",
      data: {
        requiredPlan: "pro",
        hints: ["Ask a workspace administrator to review the subscription plan."]
      }
    });
  }

  if (user?.deactivated && input.passive) {
    throw new ORPCError("GUEST_ACCESS_PAUSED", { status: 403 });
  }

  if (user?.deactivated) data = await resolveDeactivatedGuest(data);

  return { ...data, subscriptionPlan };
};

export { getSessionData };
