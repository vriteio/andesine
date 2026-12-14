/** @jsxImportSource react */

import {
  Body,
  Button,
  Container,
  Html,
  Link,
  Preview,
  Section,
  Tailwind,
  Text
} from "@react-email/components";
import * as React from "react";
import { PUBLIC_APP_URL } from "../src/constants";
import { EmailFooter } from "../src/email-footer";
import { EmailHeader } from "../src/email-header";
import { EmailHead } from "../src/email-head";

interface NotificationItem {
  text: string;
  excerpt?: string;
  link: string;
}
interface NotificationsProps {
  workspaceName?: string;
  items?: NotificationItem[];
  total?: number;
  settingsLink?: string;
  unsubscribeLink?: string;
}

const getNotificationsTitle = (props: NotificationsProps): string => {
  const items = props.items ?? [];
  const total = props.total ?? items.length;

  return total === 1 ? items[0].text : `${total} new notifications in ${props.workspaceName}`;
};
const Notifications: React.FC<NotificationsProps> = (props) => {
  const {
    workspaceName = "My Workspace",
    items = [],
    total = items.length,
    settingsLink = `${PUBLIC_APP_URL}/settings/personal`,
    unsubscribeLink = PUBLIC_APP_URL
  } = props;
  const title = getNotificationsTitle({ workspaceName, items, total });

  return (
    <Html>
      <EmailHead />
      <Preview>{title}</Preview>
      <Tailwind>
        <Body className="email-body bg-white text-gray-800 my-auto mx-auto font-sans">
          <Container className="email-container bg-white mx-auto w-[560px]">
            <EmailHeader>{title}</EmailHeader>
            {items.map((item, index) => (
              <Section key={index} className="mb-[16px]">
                <Text className="text-[18px] leading-[26px] my-0">
                  <Link href={item.link} className="text-gray-900 underline">
                    {item.text}
                  </Link>
                </Text>
                {item.excerpt && (
                  <Text className="text-[16px] leading-[24px] text-gray-500 my-[4px]">
                    {item.excerpt}
                  </Text>
                )}
              </Section>
            ))}
            {total > items.length && (
              <Text className="text-[16px] leading-[24px] text-gray-500">
                And {total - items.length} more in the app.
              </Text>
            )}
            {total === 1 && (
              <Section className="text-center mt-[12px] mb-[24px]">
                <Button
                  href={items[0].link}
                  className="email-button inline-block bg-gray-900 text-white text-[16px] font-medium py-[12px] rounded-[8px] w-[560px]"
                >
                  Open
                </Button>
              </Section>
            )}
            <Text className="text-[14px] leading-[20px] text-gray-500">
              You get these emails for {workspaceName}.{" "}
              <Link href={settingsLink} className="text-gray-500 underline">
                Change notification emails
              </Link>{" "}
              or{" "}
              <Link href={unsubscribeLink} className="text-gray-500 underline">
                unsubscribe
              </Link>
              .
            </Text>
            <EmailFooter />
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
};

// @ts-expect-error: React Email reads PreviewProps metadata that is absent from React.FC.
Notifications.PreviewProps = {
  workspaceName: "Acme Corp",
  items: [
    {
      text: "Cara Diaz mentioned you in Launch plan",
      excerpt: "Can you check the pricing section?",
      link: PUBLIC_APP_URL
    },
    { text: "Ben Ito replied in Launch plan", excerpt: "Done.", link: PUBLIC_APP_URL }
  ]
};

export { getNotificationsTitle, Notifications };
export type { NotificationsProps };
export default Notifications;
