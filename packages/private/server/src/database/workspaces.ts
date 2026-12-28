import { guestReactivationType, type WorkspaceTemplate } from "@andesine/contracts/entities";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar
} from "drizzle-orm/pg-core";
import { assets } from "./assets";
import { collections } from "./collections";
import { timestamps } from "./shared";

interface SubscriptionData {
  subscriptionID: string;
  seatItemID?: string;
  guestSeatItemID?: string;
  apiUsageItemID?: string;
  aiCreditItemID?: string;
  billingCycleAnchor: number;
  cancelAt: number | null;
  cancelAtPeriodEnd?: boolean;
  canceledAt: number | null;
  cancellationDetails: {
    comment: string | null;
    feedback: string | null;
    reason: string | null;
  } | null;
  collectionMethod: string;
  createdAt: number;
  currentPeriodEnd: number | null;
  currentPeriodStart: number | null;
  endedAt: number | null;
  startedAt: number;
  trialEnd: number | null;
  trialStart: number | null;
}

const guestReactivationEnum = pgEnum("guest_reactivation", guestReactivationType.enum);

const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 50 }).notNull(),
    logoAssetID: uuid("logo_asset_id").references((): AnyPgColumn => assets.id, {
      onDelete: "restrict"
    }),
    customerID: text("customer_id"),
    subscriptionStatus: text("subscription_status").notNull().default("active"),
    subscriptionPlan: text("subscription_plan").notNull().default("free"),
    subscriptionData: jsonb("subscription_data").$type<SubscriptionData>(),
    subscriptionExpiresAt: timestamp("subscription_expires_at", { withTimezone: true }),
    /** In cents. */
    spendingLimit: integer("spending_limit"),
    deletingAt: timestamp("deleting_at", { withTimezone: true }),
    linkSharing: boolean("link_sharing").notNull().default(true),
    emailSharing: boolean("email_sharing").notNull().default(true),
    maxShareExpiryDays: integer("max_share_expiry_days"),
    deactivateInactiveGuests: boolean("deactivate_inactive_guests").notNull().default(true),
    guestReactivation: guestReactivationEnum("guest_reactivation").notNull().default("automatic"),
    assistantEnabled: boolean("assistant_enabled").notNull().default(true),
    /** Set on a new workspace that waits for the welcome page to add its first content. */
    onboardingPending: boolean("onboarding_pending").notNull().default(false),
    exampleCollectionID: uuid("example_collection_id").references(
      (): AnyPgColumn => collections.id,
      { onDelete: "set null" }
    ),
    template: text("template").$type<WorkspaceTemplate>(),
    templateAppliedAt: timestamp("template_applied_at", { withTimezone: true }),
    ...timestamps
  },
  (table) => [
    uniqueIndex("workspaces_customer_id_unique")
      .on(table.customerID)
      .where(sql`${table.customerID} is not null`)
  ]
);

export { guestReactivationEnum, workspaces };
export type { SubscriptionData };
