/** @jsxImportSource react */

import {
  Body,
  Button,
  Container,
  Html,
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

interface GuestAccessRequestProps {
  workspaceName?: string;
  guestName?: string;
  reviewLink?: string;
}

const GuestAccessRequest: React.FC<GuestAccessRequestProps> = ({
  workspaceName = "My Workspace",
  guestName = "A guest",
  reviewLink = `${PUBLIC_APP_URL}/settings/guests`
}) => (
  <Html>
    <EmailHead />
    <Preview>
      {guestName} asks for access to {workspaceName} again
    </Preview>
    <Tailwind>
      <Body className="email-body bg-white text-gray-800 my-auto mx-auto font-sans">
        <Container className="email-container bg-white mx-auto w-[560px]">
          <EmailHeader>{guestName} asks for access again</EmailHeader>
          <Text className="text-[20px] leading-[28px]">
            {guestName} asks for their guest access to <strong>{workspaceName}</strong> again. A
            reactivated guest counts as a guest seat.
          </Text>
          <Section className="text-center mt-[12px] mb-[24px]">
            <Button
              href={reviewLink}
              className="email-button inline-block bg-gray-900 text-white text-[16px] font-medium py-[12px] rounded-[8px] w-[560px]"
            >
              Review
            </Button>
          </Section>
          <EmailFooter />
        </Container>
      </Body>
    </Tailwind>
  </Html>
);

// @ts-expect-error: React Email reads PreviewProps metadata that is absent from React.FC.
GuestAccessRequest.PreviewProps = {
  workspaceName: "Acme Corp",
  guestName: "Cara Diaz",
  reviewLink: `${PUBLIC_APP_URL}/settings/guests`
};

export { GuestAccessRequest };
export type { GuestAccessRequestProps };
export default GuestAccessRequest;
