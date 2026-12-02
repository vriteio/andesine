import type { Invite, Membership, Role, UserProfile } from "#web/lib/api";

interface WorkspaceMember extends Membership {
  profile: Omit<UserProfile, "email"> & { email?: string };
  admin?: boolean;
}
interface InviteDetails extends Invite {
  /** Only for admins and the invite's creator. */
  inviteLink?: string;
  workspaceID: string;
}
interface WorkspaceMemberListProps {
  canManage: boolean;
  canManageRoles: boolean;
  disabledNonAdmins: boolean;
  currentUserID?: string;
  members: WorkspaceMember[];
  membersRefreshing?: boolean;
  /** Shows only matching members; actions still see them all. */
  matches(member: WorkspaceMember): boolean;
  refreshMembers(onRevalidated?: () => void): void;
  roles: Role[];
}
interface InviteListProps {
  invites: InviteDetails[];
  invitesRefreshing?: boolean;
  refreshInvites(onRevalidated?: () => void): void;
  roles: Role[];
}
interface InvitationSubsectionProps {
  label?: string;
  invites: InviteDetails[];
  roles: Role[];
}

export type {
  InvitationSubsectionProps,
  InviteDetails,
  InviteListProps,
  WorkspaceMember,
  WorkspaceMemberListProps
};
