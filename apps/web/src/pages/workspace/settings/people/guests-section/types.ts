import type { MemberDetails } from "@andesine/contracts/memberships";
import type { Membership } from "#web/lib/api";

interface WorkspaceGuest extends Omit<MemberDetails, "kind" | "roleID">, Membership {}

export type { WorkspaceGuest };
