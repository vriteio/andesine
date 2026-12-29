import { toUUID } from "@andesine/contracts/primitives";
import { isAssistantConfigured } from "#backend/lib/assistant";
import {
  loadOnboarding,
  type Onboarding,
  type OnboardingMember,
  trackOnboardingSteps
} from "#backend/lib/onboarding";
import { getViewerID, isAdminAuthorization, withAuthorization } from "#backend/lib/policy";

const getOnboarding = withAuthorization<object, undefined, Onboarding | null>(
  {},
  async ({ auth, database, workspaceID }) => {
    const viewerID = getViewerID(auth);

    if (!viewerID || !isAdminAuthorization(auth)) return null;

    const member: OnboardingMember = {
      workspaceID,
      membershipID: toUUID(viewerID),
      userID: toUUID(auth.session!.userID)
    };
    const onboarding = await loadOnboarding(database, member, isAssistantConfigured);

    if (!onboarding) return null;

    await trackOnboardingSteps(database, member, onboarding);

    const isFinished = onboarding.steps.every(({ step, done, prompted }) => {
      return done || (step === "invite" && !prompted);
    });

    return isFinished ? null : onboarding;
  }
);

export { getOnboarding };
