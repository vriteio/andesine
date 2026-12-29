import { type Component } from "solid-js";

import { WorkspaceProfileSection } from "./profile-section";
import { AssistantSection } from "./assistant-section";
import { NotificationsSection } from "./notifications-section";
import { WorkspaceDeleteSection } from "./delete-section";

const WorkspaceSettingsPage: Component = () => (
  <>
    <WorkspaceProfileSection />
    <NotificationsSection />
    <AssistantSection />
    <WorkspaceDeleteSection />
  </>
);

export default WorkspaceSettingsPage;
