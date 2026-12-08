import { client } from "#web/lib/api";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { Button, Dialog } from "@andesine/components";
import { createMutation } from "@tanstack/solid-query";
import { type Component, createSignal, onMount } from "solid-js";

interface LandingDraft {
  content: { type: "doc" };
  collectionID: string | null;
  seed?: boolean;
}

interface LandingCollection {
  id: string;
  name: string;
  parentID: string | null;
}

interface LandingWorkspace {
  collections: LandingCollection[];
  entries: LandingDraft[];
}

// Written by the landing page's editor demo (`apps/landing/src/components/shell/drafts.ts`).
const STORAGE_KEY = "andesine:workspace";

// Seeded entries that weren't edited stay out.
const readLandingWorkspace = (): LandingWorkspace => {
  try {
    const workspace = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const entries: LandingDraft[] = Array.isArray(workspace.entries) ? workspace.entries : [];

    return {
      collections: Array.isArray(workspace.collections) ? workspace.collections : [],
      entries: entries.filter((draft) => draft?.content?.type === "doc" && !draft.seed)
    };
  } catch {
    return { collections: [], entries: [] };
  }
};
const clearLandingDrafts = (): void => localStorage.removeItem(STORAGE_KEY);

// Offers to move the drafts written on the landing page into the workspace.
const LandingDraftsDialog: Component = () => {
  const notify = useNotify();
  const { currentWorkspace } = useWorkspace();
  const [workspace, setWorkspace] = createSignal<LandingWorkspace>({
    collections: [],
    entries: []
  });
  const [dismissed, setDismissed] = createSignal(false);
  const addMutation = createMutation(() => ({
    // Parents first, in the landing page's order.
    mutationFn: async () => {
      const { collections, entries } = workspace();
      const collectionIDs = new Map<string | null, string | undefined>([[null, undefined]]);
      const createCollections = async (parentID: string | null): Promise<void> => {
        for (const collection of collections.filter((current) => current.parentID === parentID)) {
          const created = await client.collections.create({
            name: collection.name,
            parentID: collectionIDs.get(parentID)
          });

          collectionIDs.set(collection.id, created.id);
          await createCollections(collection.id);
        }
      };

      await createCollections(null);

      for (const draft of entries) {
        await client.entries.create({
          document: draft.content,
          collectionID: collectionIDs.get(draft.collectionID)
        });
      }
    },
    onSuccess: () => {
      clearLandingDrafts();
      setWorkspace({ collections: [], entries: [] });
      notify({ type: "success", text: "Drafts added to the workspace" });
    },
    onError: () => {
      notify({ type: "error", text: "Couldn't add the drafts" });
    }
  }));

  const drafts = (): number => workspace().entries.length;
  const discard = (): void => {
    clearLandingDrafts();
    setWorkspace({ collections: [], entries: [] });
  };

  onMount(() => setWorkspace(readLandingWorkspace()));

  return (
    <Dialog
      opened={drafts() > 0 && !dismissed() && Boolean(currentWorkspace()?.admin)}
      onOverlayClick={() => setDismissed(true)}
      size="small"
    >
      <div class="flex flex-col gap-0.5">
        <h3 class="text-lg font-semibold leading-tight">Add your drafts?</h3>
        <p class="text-sm leading-tight text-gray-400">
          You wrote {drafts() === 1 ? "1 draft" : `${drafts()} drafts`} before you signed up. Add
          them to this workspace, or discard them.
        </p>
      </div>
      <div class="flex gap-2">
        <Button
          class="flex-1"
          variant="secondary"
          disabled={addMutation.isPending}
          onClick={discard}
        >
          Discard
        </Button>
        <Button class="flex-1" loading={addMutation.isPending} onClick={() => addMutation.mutate()}>
          Add drafts
        </Button>
      </div>
    </Dialog>
  );
};

export { LandingDraftsDialog };
