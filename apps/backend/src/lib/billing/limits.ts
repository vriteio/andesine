// SPDX-License-Identifier: Elastic-2.0
import { ORPCError } from "@orpc/server";
import { estimateSpend, getMeterPrices, type MeterPrices } from "./spending";
import type { UsageTotals } from "./usage";

interface UsageLimitInput {
  usage: UsageTotals;
  plan: string;
  headers?: Headers;
}

/** In cents. */
interface Spending {
  prices: MeterPrices;
  limit: number;
  estimated: number;
}

const throwMonthlyLimit = (
  { usage, headers }: UsageLimitInput,
  limit: "api-calls" | "ai-credits" | "spending",
  message: string
): never => {
  const retryAfter = Math.max(Math.ceil((usage.resetDate.getTime() - Date.now()) / 1000), 1);

  headers?.set("Retry-After", `${retryAfter}`);
  throw new ORPCError("TOO_MANY_REQUESTS", {
    message,
    data: {
      limit,
      retryAfterSeconds: retryAfter,
      hints: ["Wait for the usage limit to reset, or ask a workspace admin to change it."]
    }
  });
};
const assertAPICallLimit = (input: UsageLimitInput): void => {
  const { total, limit } = input.usage.apiCalls;

  if (input.plan === "pro" || total + 1 <= limit) return;

  throwMonthlyLimit(
    input,
    "api-calls",
    `API request limit reached (${limit} requests/month on the Free plan). Upgrade to Pro for higher limits.`
  );
};
const assertAICreditLimit = (input: UsageLimitInput, credits: number): void => {
  const { total, limit } = input.usage.aiCredits;

  if (input.plan === "pro" || total + credits <= limit) return;

  throwMonthlyLimit(
    input,
    "ai-credits",
    `AI credit limit reached (${limit} credits/month on the Free plan). Upgrade to Pro for more credits.`
  );
};
const getSpending = async ({ usage, plan }: UsageLimitInput): Promise<Spending | null> => {
  if (plan !== "pro" || usage.spendingLimit === null) return null;

  const prices = await getMeterPrices().catch((error: unknown) => {
    console.error("Failed to load meter prices", { error });

    return null;
  });

  return prices && { prices, limit: usage.spendingLimit, estimated: estimateSpend(usage, prices) };
};
const assertSpendingLimit = async (input: UsageLimitInput): Promise<Spending | null> => {
  const spending = await getSpending(input);

  if (spending && spending.estimated >= spending.limit) {
    throwMonthlyLimit(
      input,
      "spending",
      "Monthly spending limit reached. A workspace admin can raise it in the billing settings."
    );
  }

  return spending;
};

export { assertAICreditLimit, assertAPICallLimit, assertSpendingLimit, getSpending };
