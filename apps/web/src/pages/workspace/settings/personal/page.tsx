import { type Component } from "solid-js";
import { ProfileSection } from "./profile-section";
import { SecuritySection } from "./security-section";
import { NotificationsSection } from "./notifications-section";
import { ConnectedAppsSection } from "./connected-apps-section";
import { AccountDeleteSection } from "./delete-section";

const PersonalSettingsPage: Component = () => (
  <>
    <ProfileSection />
    <SecuritySection />
    <NotificationsSection />
    <ConnectedAppsSection />
    <AccountDeleteSection />
  </>
);

export default PersonalSettingsPage;
