import { memberships, workspaces } from "@andesine/server/database";
import { type WorkspaceTemplate } from "@andesine/contracts/entities";
import { toUUID } from "@andesine/contracts/primitives";
import { ORPCError } from "@orpc/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "#backend/lib/adapters";
import { config } from "#backend/lib/config";
import { enqueueCurrentEntrySync } from "#backend/lib/queue";
import {
  AGENT_NOTES,
  PAGES_EXTENSION_NAME,
  TEMPLATE_SEEDS,
  TEMPLATES_PATH,
  workspaceTemplates
} from "#backend/lib/onboarding";
import { getUserAuthorization, isAdminAuthorization, type SessionData } from "#backend/lib/policy";
import { Extensions } from "#backend/services/extensions";
import { Memberships } from "#backend/services/memberships";
import {
  seedAgentNotes,
  seedBuiltInEntries,
  seedCollection,
  seedEntries,
  type SeedContext
} from "./seed";

interface ApplyWorkspaceTemplateInput {
  auth: SessionData;
  template: WorkspaceTemplate;
}

const setOnboardingPending = async (
  workspaceID: string,
  onboardingPending: boolean
): Promise<boolean> => {
  const updated = await db
    .update(workspaces)
    .set({ onboardingPending })
    .where(
      and(
        eq(workspaces.id, toUUID(workspaceID)),
        eq(workspaces.onboardingPending, !onboardingPending)
      )
    )
    .returning({ id: workspaces.id });

  return updated.length > 0;
};

const isFirstWorkspace = async (userID: string, workspaceID: string): Promise<boolean> => {
  const [first] = await db
    .select({ workspaceID: memberships.workspaceID })
    .from(memberships)
    .where(eq(memberships.userID, toUUID(userID)))
    .orderBy(asc(memberships.createdAt))
    .limit(1);

  return first?.workspaceID === toUUID(workspaceID);
};

/**
 * Adds the first content of a new workspace, once: a template with its own guide, or the general
 * guide for a skip. After a skip, only the user's first workspace gets content.
 */
const applyWorkspaceTemplate = async (input: ApplyWorkspaceTemplateInput) => {
  const { auth } = input;

  if (!isAdminAuthorization(auth)) {
    throw new ORPCError("FORBIDDEN", { message: "Only admins can add the first content" });
  }

  const { memberID, userID } = getUserAuthorization(auth)!;
  const staysEmpty =
    input.template === "guide" && !(await isFirstWorkspace(userID, auth.workspaceID));
  const context: SeedContext = {
    auth,
    contributorIDs: [memberID],
    collections: [],
    entryIDs: []
  };

  // Claimed first, so two requests can't both add content.
  const claimed = await setOnboardingPending(auth.workspaceID, false);

  if (!claimed) {
    throw new ORPCError("CONFLICT", { message: "The workspace already has its first content" });
  }

  if (staysEmpty) return null;

  try {
    for (const example of workspaceTemplates[input.template](config.PUBLIC_API_URL)) {
      await seedCollection(context, example);
    }

    // Before the template's entries, so the last entry created is still the template's first.
    await seedBuiltInEntries(context, TEMPLATES_PATH, TEMPLATE_SEEDS[input.template]);
    await seedAgentNotes(context, AGENT_NOTES);
    await seedEntries(context);
  } catch (error) {
    // shortcut: content added before the failure stays, so a retry can duplicate it; clean up if failures show up.
    await setOnboardingPending(auth.workspaceID, true);

    throw error;
  }

  // The workspace is empty here, so the first collection is the guide, at the top.
  const collectionID = context.collections[0].id;
  // Entries are created in reverse, so the first entry is the last one created.
  const entryID = context.entryIDs[context.entryIDs.length - 1];

  await Memberships.setCurrentEntry({ auth, entryID });
  await db
    .update(workspaces)
    .set({
      exampleCollectionID: toUUID(collectionID),
      template: input.template,
      // The database's clock, as for the entries' dates.
      templateAppliedAt: sql`now()`
    })
    .where(eq(workspaces.id, toUUID(auth.workspaceID)));
  await enqueueCurrentEntrySync({ workspaceID: auth.workspaceID, entryIDs: context.entryIDs });

  // Docs elements show as site components with Pages; without it, the guide says how to install it.
  if (input.template === "docs") {
    await Extensions.install({ auth, name: PAGES_EXTENSION_NAME }).catch((error: unknown) => {
      console.error("Couldn't install Andesine Pages for the docs template", error);
    });
  }

  return { collectionID, entryID };
};

export { applyWorkspaceTemplate };
