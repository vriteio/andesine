import { trackEvent } from "#backend/lib/analytics";
import { getInProcessFetch } from "#backend/lib/transport/assistant";
import { authorized } from "#backend/lib/transport/middleware/authorized";
import { Assistant } from "#backend/services/assistant";
import { api } from "./implement";

const handlers = api.assistant;
const authorizedHandlers = handlers.use(authorized);
const assistantRouter = handlers.router({
  complete: authorizedHandlers.complete.handler(({ context, input, signal }) => {
    return Assistant.complete({ ...input, auth: context.auth, signal });
  }),
  prepareCompletion: authorizedHandlers.prepareCompletion.handler(({ context, input }) => {
    return Assistant.prepareCompletion({ ...input, auth: context.auth });
  }),
  savedCommands: authorizedHandlers.savedCommands.handler(({ context }) => {
    return Assistant.listSavedCommands({ auth: context.auth });
  }),
  conversations: {
    list: authorizedHandlers.conversations.list.handler(({ context }) => {
      return Assistant.conversations.list({ auth: context.auth });
    }),
    get: authorizedHandlers.conversations.get.handler(({ context, input }) => {
      return Assistant.conversations.get({ ...input, auth: context.auth });
    }),
    send: authorizedHandlers.conversations.send.handler(async ({ context, input }) => {
      const messages = await Assistant.conversations.send({ ...input, auth: context.auth });

      trackEvent("assistant_asked", context.auth, {
        follow_up: Boolean(input.id),
        entry: Boolean(input.context.entryID),
        selection: Boolean(input.context.selection)
      });

      return messages;
    }),
    stop: authorizedHandlers.conversations.stop.handler(({ context, input }) => {
      return Assistant.conversations.stop({ ...input, auth: context.auth });
    }),
    rewind: authorizedHandlers.conversations.rewind.handler(({ context, input }) => {
      return Assistant.conversations.rewind({ ...input, auth: context.auth });
    }),
    delete: authorizedHandlers.conversations.delete.handler(({ context, input }) => {
      return Assistant.conversations.delete({ ...input, auth: context.auth });
    }),
    completeCommand: authorizedHandlers.conversations.completeCommand.handler(
      ({ context, input }) => {
        return Assistant.conversations.completeCommand({ ...input, auth: context.auth });
      }
    ),
    applyProposal: authorizedHandlers.conversations.applyProposal.handler(
      async ({ context, input }) => {
        const message = await Assistant.proposals.applyInConversation({
          ...input,
          auth: context.auth,
          cookie: context.reqHeaders?.get("cookie") ?? "",
          fetch: getInProcessFetch()
        });

        if (message.proposal?.state === "applied") {
          trackEvent("assistant_proposal_applied", context.auth, { trigger: "conversation" });
        }

        return message;
      }
    ),
    dismissProposal: authorizedHandlers.conversations.dismissProposal.handler(
      async ({ context, input }) => {
        const message = await Assistant.proposals.dismissInConversation({
          ...input,
          auth: context.auth
        });

        trackEvent("assistant_proposal_dismissed", context.auth, { trigger: "conversation" });

        return message;
      }
    )
  },
  onboarding: {
    get: authorizedHandlers.onboarding.get.handler(({ context }) => {
      return Assistant.onboarding.get({ auth: context.auth });
    }),
    record: authorizedHandlers.onboarding.record.handler(({ context, input }) => {
      return Assistant.onboarding.record({ ...input, auth: context.auth });
    }),
    restart: authorizedHandlers.onboarding.restart.handler(async ({ context }) => {
      await Assistant.onboarding.restart({ auth: context.auth });
      trackEvent("onboarding_restarted", context.auth);
    })
  }
});

export { assistantRouter };
