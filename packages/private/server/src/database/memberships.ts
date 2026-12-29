import { membershipKindType, notificationEmailType } from "@andesine/contracts/entities";
import { ne } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  pgEnum,
  pgTable,
  timestamp,
  unique,
  uuid
} from "drizzle-orm/pg-core";
import { entries } from "./entries";
import { roles } from "./roles";
import { timestamps } from "./shared";
import { users } from "./users";
import { workspaces } from "./workspaces";

const membershipKindEnum = pgEnum("membership_kind", {
  ...membershipKindType.enum,
  assistant: "assistant"
} as const);
const notificationEmailEnum = pgEnum("notification_email", notificationEmailType.enum);

const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    workspaceID: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userID: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Guests keep the Viewer role, as the column is required; their grants give access. */
    roleID: uuid("role_id").notNull(),
    kind: membershipKindEnum("kind").notNull().default("member"),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    /** Deactivated by an admin, so only an admin reactivates the guest. */
    deactivatedManually: boolean("deactivated_manually").notNull().default(false),
    accessRequestedAt: timestamp("access_requested_at", { withTimezone: true }),
    currentEntryID: uuid("current_entry_id").references(() => entries.id, {
      onDelete: "set null"
    }),
    notificationEmail: notificationEmailEnum("notification_email").notNull().default("all"),
    ...timestamps
  },
  (table) => [
    unique("memberships_workspace_id_id_unique").on(table.workspaceID, table.id),
    unique("memberships_workspace_user_unique").on(table.workspaceID, table.userID),
    foreignKey({
      name: "memberships_workspace_role_fk",
      columns: [table.workspaceID, table.roleID],
      foreignColumns: [roles.workspaceID, roles.id]
    }).onDelete("restrict"),
    index("memberships_user_id_idx").on(table.userID),
    index("memberships_role_id_idx").on(table.roleID)
  ]
);

const isPersonMembership = ne(memberships.kind, "assistant");

export { isPersonMembership, membershipKindEnum, memberships, notificationEmailEnum };
