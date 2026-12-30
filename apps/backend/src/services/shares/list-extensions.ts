import { type ExtensionViews } from "@andesine/contracts/extensions";
import { withAuthorization } from "#backend/lib/policy";
import { resolveVisitorEntry, type VisitorEntry } from "#backend/lib/shares";
import { Extensions } from "#backend/services/extensions";

/** Registry extensions, without backend or granted permissions. */
const listShareExtensions = withAuthorization<object, VisitorEntry, ExtensionViews>(
  {
    actions: ({ resolved }) => ({ entries: [{ action: "entry:read", ...resolved }] }),
    resolve: async ({ auth }) => resolveVisitorEntry(auth)
  },
  ({ auth, authorizationScope }) => {
    return Extensions.listViews({ auth, skipAuthorization: authorizationScope });
  }
);

export { listShareExtensions };
