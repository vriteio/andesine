import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { timestamps } from "./shared";
import { workspaces } from "./workspaces";

const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "processing",
  "delivered",
  "failed"
]);

const usageMeterEnum = pgEnum("usage_meter", ["api-calls", "ai-credits"]);

const dailyUsage = pgTable(
  "daily_usage",
  {
    workspaceID: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    usageDate: date("usage_date", { mode: "string" }).notNull(),
    /** API calls. */
    requestCount: bigint("request_count", { mode: "number" }).notNull().default(0),
    aiCreditCount: bigint("ai_credit_count", { mode: "number" }).notNull().default(0),
    /** API calls made through MCP, also counted in `requestCount`. */
    mcpRequestCount: bigint("mcp_request_count", { mode: "number" }).notNull().default(0)
  },
  (table) => [
    primaryKey({ columns: [table.workspaceID, table.usageDate] }),
    check("daily_usage_request_count_nonnegative", sql`${table.requestCount} >= 0`),
    check("daily_usage_ai_credit_count_nonnegative", sql`${table.aiCreditCount} >= 0`),
    check("daily_usage_mcp_request_count_nonnegative", sql`${table.mcpRequestCount} >= 0`)
  ]
);

/** The last UTC day of `daily_usage` reported to product analytics. */
const analyticsUsageCursor = pgTable(
  "analytics_usage_cursor",
  {
    id: integer("id").primaryKey().default(1),
    reportedThrough: date("reported_through", { mode: "string" }).notNull(),
    ...timestamps
  },
  (table) => [check("analytics_usage_cursor_single_row", sql`${table.id} = 1`)]
);

const usageLedger = pgTable(
  "usage_ledger",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceID: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    usageDate: date("usage_date", { mode: "string" }).notNull(),
    meter: usageMeterEnum("meter").notNull().default("api-calls"),
    quantity: bigint("quantity", { mode: "number" }).notNull(),
    stripeEventIdentifier: uuid("stripe_event_identifier").notNull().defaultRandom(),
    status: deliveryStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    availableAt: timestamp("available_at", { withTimezone: true }).notNull().defaultNow(),
    reportedAt: timestamp("reported_at", { withTimezone: true }),
    lastError: text("last_error"),
    ...timestamps
  },
  (table) => [
    unique("usage_ledger_stripe_identifier_unique").on(table.stripeEventIdentifier),
    uniqueIndex("usage_ledger_pending_workspace_date_meter_unique")
      .on(table.workspaceID, table.usageDate, table.meter)
      .where(sql`${table.status} = 'pending'`),
    check("usage_ledger_quantity_positive", sql`${table.quantity} > 0`),
    index("usage_ledger_delivery_idx").on(table.status, table.availableAt)
  ]
);

/**
 * A workspace's usage and highest seat count in a UTC month. Usage adds to it atomically, so the
 * usage over the Pro pool (seats × the per-seat amounts) is exact under concurrent requests.
 */
const billingPeriods = pgTable(
  "billing_periods",
  {
    workspaceID: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    periodStart: date("period_start", { mode: "string" }).notNull(),
    apiCalls: bigint("api_calls", { mode: "number" }).notNull().default(0),
    aiCredits: bigint("ai_credits", { mode: "number" }).notNull().default(0),
    /** 0 when unknown, e.g. for months before seats were recorded. */
    seats: integer("seats").notNull().default(0),
    /** Highest count of active guests. */
    guestSeats: integer("guest_seats").notNull().default(0)
  },
  (table) => [primaryKey({ columns: [table.workspaceID, table.periodStart] })]
);

export {
  analyticsUsageCursor,
  billingPeriods,
  dailyUsage,
  deliveryStatusEnum,
  usageLedger,
  usageMeterEnum
};
