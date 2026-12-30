import { type ExtensionViews } from "@andesine/contracts/extensions";
import { withAuthorization } from "#backend/lib/policy";
import { ORPCError } from "@orpc/server";
import { getConfiguration } from "./get-configuration";
import { listActiveViews } from "./list-active-views";
import { listRuntime } from "./list-runtime";

/** What a read-only page needs to draw element views, without backend or granted permissions. */
const listViews = withAuthorization<object, undefined, ExtensionViews>(
  { permissions: { session: true, key: ["read:entries"] } },
  async ({ auth, authorizationScope }) => {
    // Extensions can't read each other's configuration.
    if (auth.type === "extension") throw new ORPCError("FORBIDDEN");

    const [runtime, activeViews] = await Promise.all([
      listRuntime({ auth, skipAuthorization: authorizationScope }),
      listActiveViews({ auth, skipAuthorization: authorizationScope })
    ]);

    // Only for the extensions whose element views run on the page.
    const viewExtensionIDs = new Set(activeViews.map(({ extensionID }) => extensionID));
    const configurations = await Promise.all(
      runtime
        .filter(({ id }) => viewExtensionIDs.has(id))
        .map(async ({ id }) => {
          const { values } = await getConfiguration({
            auth,
            extensionID: id,
            skipAuthorization: authorizationScope
          });

          return [id, values] as const;
        })
    );

    return {
      configurations: Object.fromEntries(configurations),
      runtime: runtime.map((extension) => ({
        ...extension,
        grant: { ...extension.grant, permissions: [], backendURL: null }
      })),
      activeViews
    };
  }
);

export { listViews };
