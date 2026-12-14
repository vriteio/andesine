import { type Component } from "solid-js";

import { WorkspaceProfileSection } from "./profile-section";
import { NotificationsSection } from "./notifications-section";
import { WorkspaceDeleteSection } from "./delete-section";

const WorkspaceSettingsPage: Component = () => (
  <>
    <WorkspaceProfileSection />
    <NotificationsSection />
    <WorkspaceDeleteSection />
  </>
);

export default WorkspaceSettingsPage;
