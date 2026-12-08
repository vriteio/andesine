import { useWorkspace } from "#web/context/workspace";

/** Guests, groups and per-person access need Pro and the memberships permission. */
const useCanManageGuests = () => {
  const { currentWorkspace, hasPermission } = useWorkspace();

  return () => currentWorkspace()?.subscriptionPlan === "pro" && hasPermission("memberships");
};

export { useCanManageGuests };
