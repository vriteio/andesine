import { listMembers } from "./list";
import { type MemberDetails } from "@andesine/contracts/memberships";
import { type UserMembership, listUserMemberships } from "./list-for-user";
import { updateMember } from "./update";
import { removeMember } from "./remove";
import { inviteMember } from "./invite";
import { acceptInvite } from "./accept-invite";
import { type InviteDetails, listInvites } from "./list-invites";
import { revokeInvite } from "./revoke-invite";
import { resendInvite } from "./resend-invite";
import { setCurrentEntry } from "./set-current-entry";
import { listMemberAccess } from "./list-access";
import { setMemberAccess } from "./set-access";
import { requestAccess } from "./request-access";
import { getGuestPolicy } from "./get-guest-policy";
import { updateGuestPolicy } from "./update-guest-policy";

const Memberships = {
  list: listMembers,
  listForUser: listUserMemberships,
  update: updateMember,
  remove: removeMember,
  invite: inviteMember,
  acceptInvite,
  listInvites,
  setCurrentEntry,
  revokeInvite,
  resendInvite,
  listAccess: listMemberAccess,
  setAccess: setMemberAccess,
  requestAccess,
  getGuestPolicy,
  updateGuestPolicy
};

export { Memberships };
export type { MemberDetails, InviteDetails, UserMembership };
