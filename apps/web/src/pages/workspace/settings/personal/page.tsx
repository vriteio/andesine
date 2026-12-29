import { type Component, Show } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { ProfileSection } from "./profile-section";
import { SecuritySection } from "./security-section";
import { AppearanceSection } from "./appearance-section";
import { WritingSection } from "./writing-section";
import { NotificationsSection } from "../workspace/notifications-section";
import { ConnectedAppsSection } from "./connected-apps-section";
import { AccountDeleteSection } from "./delete-section";

const PersonalSettingsPage: Component = () => {
  const { currentWorkspace } = useWorkspace();
  const assistantAvailable = () => {
    const workspace = currentWorkspace();

    return Boolean(
      workspace?.assistant.configured && workspace.assistant.enabled && !workspace.guest
    );
  };

  return (
    <>
      <ProfileSection />
      <AppearanceSection />
      <Show when={assistantAvailable()}>
        <div class="hidden md:contents">
          <WritingSection />
        </div>
      </Show>
      <SecuritySection />
      {/* Guests can't open the workspace page, so their setting stays here. */}
      <Show when={currentWorkspace()?.guest}>
        <NotificationsSection />
      </Show>
      <ConnectedAppsSection />
      <AccountDeleteSection />
    </>
  );
};

export default PersonalSettingsPage;
