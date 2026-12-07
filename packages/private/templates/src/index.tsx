/** @jsxImportSource react */

import { render } from "@react-email/render";
import { EntryShare, type EntryShareProps } from "../emails/entry-share";
import { VerificationOTP, type VerificationOTPProps } from "../emails/verification-otp";
import { WorkspaceInvite, type WorkspaceInviteProps } from "../emails/workspace-invite";
import { SessionVerification, type SessionVerificationProps } from "../emails/session-verification";
import { SpendingAlert, type SpendingAlertProps } from "../emails/spending-alert";
import { GuestAccessRequest, type GuestAccessRequestProps } from "../emails/guest-access-request";
import {
  getNotificationsTitle,
  Notifications,
  type NotificationsProps
} from "../emails/notifications";
import React from "react";

type EmailTemplateProps = {
  "verification-otp": VerificationOTPProps;
  "session-verification": SessionVerificationProps;
  "workspace-invite": WorkspaceInviteProps;
  "entry-share": EntryShareProps;
  "spending-alert": SpendingAlertProps;
  "guest-access-request": GuestAccessRequestProps;
  "notifications": NotificationsProps;
};
type EmailTemplates = {
  [E in keyof EmailTemplateProps]: {
    component: React.FC<EmailTemplateProps[E]>;
    subject: (props: EmailTemplateProps[E]) => string;
  };
};

const emails: EmailTemplates = {
  "verification-otp": {
    component: VerificationOTP,
    subject: (props) => {
      if (props.type === "sign-in") {
        return "Your sign-in code | Andesine";
      }

      return "Verify your email | Andesine";
    }
  },
  "session-verification": {
    component: SessionVerification,
    subject: () => "Verify it's you | Andesine"
  },
  "workspace-invite": {
    component: WorkspaceInvite,
    subject: (props) => {
      return props.collectionNames?.length
        ? `You've been invited to ${props.workspaceName} as a guest | Andesine`
        : "You've been invited to a workspace | Andesine";
    }
  },
  "entry-share": {
    component: EntryShare,
    subject: (props) =>
      `${props.sharerName ?? "Someone"} shared ${props.entryName} with you | Andesine`
  },
  "guest-access-request": {
    component: GuestAccessRequest,
    subject: (props) => `${props.guestName ?? "A guest"} asks for access again | Andesine`
  },
  "notifications": {
    component: Notifications,
    subject: (props) => `${getNotificationsTitle(props)} | Andesine`
  },
  "spending-alert": {
    component: SpendingAlert,
    subject: (props) => {
      return props.threshold && props.threshold >= 100
        ? "Spending limit reached | Andesine"
        : "Spending limit almost reached | Andesine";
    }
  }
};
const getEmailContent = <E extends keyof EmailTemplates>(
  template: E,
  props: EmailTemplateProps[E],
  options?: { plainText?: boolean }
) => {
  const Component = emails[template].component as React.FC<EmailTemplateProps[E]>;

  const email = <Component {...props} />;

  return options?.plainText ? render(email, { plainText: true }) : render(email);
};
const getEmailSubject = <E extends keyof EmailTemplates>(
  template: E,
  props: EmailTemplateProps[E]
): string => emails[template].subject(props);

export { getEmailContent, getEmailSubject };
export type { EmailTemplates, EmailTemplateProps };
