import { ActionConfirmationContent } from "#web/components/action-confirmation-dialog";
import { client } from "#web/lib/api";
import { captureEvent } from "#web/lib/analytics";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { Dialog } from "@andesine/components";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createEffect, createSignal, onMount } from "solid-js";

interface LandingDraft {
  content: { type: "doc" };
  collectionID: string | null;
  seed?: boolean;
}

interface LandingCollection {
  id: string;
  name: string;
  parentID: string | null;
  // Set once added, so a retry after a failure skips it.
  addedID?: string;
}

interface LandingWorkspace {
  collections: LandingCollection[];
  entries: LandingDraft[];
}

// Written by the landing page's editor demo (`apps/landing/src/components/shell/drafts.ts`).
const STORAGE_KEY = "andesine:workspace";
const [landingDraftsOpened, setLandingDraftsOpened] = createSignal(false);

// Collections holding the drafts, with their parents; a loop in the parents ends at a repeat.
const getUsedCollections = (workspace: LandingWorkspace): LandingCollection[] => {
  const collections = new Map(
    workspace.collections.map((collection) => [collection.id, collection])
  );
  const usedIDs = new Set<string>();

  for (const draft of workspace.entries) {
    let id = draft.collectionID;

    while (id && !usedIDs.has(id)) {
      usedIDs.add(id);
      id = collections.get(id)?.parentID ?? null;
    }
  }

  return workspace.collections.filter((collection) => usedIDs.has(collection.id));
};
// Seeded entries that weren't edited stay out, with the collections left empty.
const readLandingWorkspace = (): LandingWorkspace => {
  try {
    const workspace = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const entries: LandingDraft[] = Array.isArray(workspace.entries) ? workspace.entries : [];
    const kept = {
      collections: Array.isArray(workspace.collections) ? workspace.collections : [],
      entries: entries.filter((draft) => draft?.content?.type === "doc" && !draft.seed)
    };

    return { ...kept, collections: getUsedCollections(kept) };
  } catch {
    return { collections: [], entries: [] };
  }
};
const writeLandingWorkspace = (workspace: LandingWorkspace): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
};
const clearLandingDrafts = (): void => {
  localStorage.removeItem(STORAGE_KEY);
};

// Offers to move the drafts written on the landing page into the workspace.
const LandingDraftsDialog: Component = () => {
  const notify = useNotify();
  const { content, currentWorkspace } = useWorkspace();
  const [workspace, setWorkspace] = createSignal<LandingWorkspace>({
    collections: [],
    entries: []
  });
  const [dismissed, setDismissed] = createSignal(false);

  const drafts = (): number => workspace().entries.length;
  const opened = (): boolean => {
    return drafts() > 0 && !dismissed() && Boolean(currentWorkspace()?.admin);
  };
  // An added collection deleted before a retry is added again.
  const isStillAdded = (addedID?: string): addedID is string => {
    if (!addedID) return false;

    return content.loading() || Boolean(content.collections.get({ collectionID: addedID }));
  };
  // Each added item is stored at once, so a retry after a failure goes on from there.
  const update = (next: LandingWorkspace): void => {
    setWorkspace(next);
    writeLandingWorkspace(next);
  };
  const discard = (): void => {
    clearLandingDrafts();
    setWorkspace({ collections: [], entries: [] });
  };

  const addMutation = createMutation(() => ({
    // Parents first, in the landing page's order; another tab may have added the drafts already.
    mutationFn: async () => {
      setWorkspace(readLandingWorkspace());

      const count = drafts();
      const collectionIDs = new Map<string | null, string | undefined>([[null, undefined]]);
      const visitedIDs = new Set<string>();
      const addCollections = async (parentID: string | null): Promise<void> => {
        const children = workspace().collections.filter((current) => {
          return current.parentID === parentID && !visitedIDs.has(current.id);
        });

        for (const collection of children) {
          const addedID = isStillAdded(collection.addedID)
            ? collection.addedID
            : (
                await client.collections.create({
                  name: collection.name,
                  parentID: collectionIDs.get(parentID)
                })
              ).id;

          visitedIDs.add(collection.id);
          collectionIDs.set(collection.id, addedID);
          update({
            ...workspace(),
            collections: workspace().collections.map((current) => {
              return current.id === collection.id ? { ...current, addedID } : current;
            })
          });
          await addCollections(collection.id);
        }
      };

      await addCollections(null);

      // Last first, as each new entry goes to the top of its collection.
      for (const draft of workspace().entries.toReversed()) {
        await client.entries.create({
          document: draft.content,
          collectionID: collectionIDs.get(draft.collectionID)
        });
        update({ ...workspace(), entries: workspace().entries.slice(0, -1) });
      }

      return count;
    },
    onSuccess: (count) => {
      captureEvent("landing_drafts_added", { entries: String(count) });
      clearLandingDrafts();
      setWorkspace({ collections: [], entries: [] });
      notify({ type: "success", text: "Drafts added to the workspace" });
    },
    onError: () => {
      notify({ type: "error", text: "Couldn't add the drafts" });
    }
  }));

  createEffect(() => setLandingDraftsOpened(opened()));
  // Deferred, as the dialog misses an opening set before its own mount finishes.
  onMount(() => setTimeout(() => setWorkspace(readLandingWorkspace())));

  return (
    <Dialog
      opened={opened()}
      onOverlayClick={() => setDismissed(true)}
      size="small"
      aria-label="Add your drafts?"
    >
      <ActionConfirmationContent
        title="Add your drafts?"
        description={`You wrote ${drafts() === 1 ? "1 draft" : `${drafts()} drafts`} before you signed up. Add them to this workspace, or discard them.`}
        affected={[]}
        action={{
          color: "primary",
          label: "Add drafts",
          loading: addMutation.isPending,
          onClick: () => addMutation.mutate()
        }}
        secondaryAction={{ label: "Discard drafts", onClick: discard }}
        onClose={() => setDismissed(true)}
      />
    </Dialog>
  );
};

export { LandingDraftsDialog, landingDraftsOpened };
