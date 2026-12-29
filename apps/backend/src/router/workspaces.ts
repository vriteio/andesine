import { getUserAuthorization } from "#backend/lib/policy";
import { emitWorkspaceStateEvent } from "#backend/events";
import { auth } from "#backend/lib/adapters";
import { toUserID, toUUID } from "@andesine/contracts/primitives";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { Workspaces } from "#backend/services/workspaces";
import { api } from "./implement";
import { capture, trackEvent } from "#backend/lib/analytics";

const handlers = api.workspaces;
const authorizedHandlers = handlers.use(authorized);
const workspacesRouter = handlers.router({
  list: authorizedHandlers.list.handler(async ({ context }) => {
    const userID = getUserAuthorization(context.auth)!.userID;
    const sessions =
      context.auth.type === "oauth"
        ? []
        : await auth.api.listDeviceSessions({
            headers: new Headers({ cookie: context.reqHeaders?.get("cookie") || "" })
          });

    const { workspaces } = await Workspaces.list({
      activeUserID: userID,
      // The active account's device cookie can expire before its session.
      userIDs: [userID, ...sessions.map((session) => toUserID(toUUID(session.user.id)))]
    });

    context.resHeaders?.set("Cache-Control", "private, no-store");

    return workspaces;
  }),
  create: authorizedHandlers.create.handler(async ({ context, input }) => {
    const newWorkspace = await Workspaces.create({
      name: input.name,
      userID: context.auth.session!.userID
    });

    await auth.api.updateUser({
      headers: new Headers({ cookie: context.reqHeaders?.get("cookie") || "" }),
      body: {
        currentWorkspaceID: newWorkspace.id
      }
    });
    emitWorkspaceStateEvent(newWorkspace.id, {
      action: "workspace:create",
      data: newWorkspace
    });

    return newWorkspace;
  }),
  update: authorizedHandlers.update.handler(async ({ context, input }) => {
    await Workspaces.update({ ...input, auth: context.auth });

    if (input.name === undefined) return;

    emitWorkspaceStateEvent(context.auth.workspaceID, {
      action: "workspace:update",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: {
        id: context.auth.workspaceID,
        name: input.name
      }
    });
  }),
  delete: authorizedHandlers.delete.handler(async ({ context }) => {
    const { entryIDs, ...result } = await Workspaces.destroy({ auth: context.auth });

    emitWorkspaceStateEvent(context.auth.workspaceID, {
      action: "workspace:delete",
      memberID: getUserAuthorization(context.auth)?.memberID,
      data: {
        id: context.auth.workspaceID,
        entryIDs
      }
    });
    trackEvent("workspace_deleted", context.auth);

    return result;
  }),
  applyTemplate: authorizedHandlers.applyTemplate.handler(async ({ context, input }) => {
    const result = await Workspaces.applyTemplate({ auth: context.auth, template: input.template });

    if (!result) return null;

    // Server-side: template entries aren't the user's own, and ad blockers can't drop use_case.
    capture("template_applied", {
      userID: getUserAuthorization(context.auth)?.userID,
      workspaceID: context.auth.workspaceID,
      properties: { template: input.template, source: context.auth.type },
      personPropertiesOnce: { use_case: input.template === "guide" ? "skipped" : input.template }
    });

    return result;
  }),
  switch: authorizedHandlers.switch.handler(({ context, input }) => {
    return Workspaces.switch({
      headers: new Headers({ cookie: context.reqHeaders?.get("cookie") || "" }),
      workspaceID: input.workspaceID,
      userID: context.auth.session!.userID
    });
  })
});

export { workspacesRouter };
