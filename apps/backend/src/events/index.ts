import { workspaceEventType, type WorkspaceEvent } from "@andesine/contracts/events";
import { type SubscribeToEvent, subscribeToEvent } from "#backend/lib/messaging";

declare module "#backend/lib/messaging/events" {
  interface Events {
    [workspaceEvent: string]: WorkspaceEvent;
  }
}

const subscribeToWorkspaceEvents: SubscribeToEvent<{
  [workspaceID: string]: WorkspaceEvent;
}> = (workspaceID, callback, options) => {
  return subscribeToEvent(`${workspaceID}:*`, callback, {
    ...options,
    schema: workspaceEventType
  });
};

export { subscribeToWorkspaceEvents };

export * from "./assistant";
export * from "./entries";
export * from "./groups";
export * from "./collections";
export * from "./comments";
export * from "./memberships";
export * from "./roles";
export * from "./keys";
export * from "./workspaces";
export * from "./publishing";
export * from "./versions";
export * from "./webhooks";
export * from "./extensions";
export * from "./schema-versions";
export * from "./schema-migrations";
export * from "./schemas";
export * from "./notifications";
