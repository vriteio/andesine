import { createContext, createSignal, type ParentComponent, useContext } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { client } from "#web/lib/api";
import { ExplorerMoveDialogs } from "./explorer-move-dialogs";
import {
  type ExplorerMoveInput,
  isSchemaMoveConfirmationRequired,
  requiresSchemaMoveConfirmation
} from "./explorer-schema-move";

interface MoveEntriesInput {
  entryIDs: string[];
  collectionID: string | null;
  targetEntryID?: string;
  edge?: "top" | "bottom" | null;
  confirmedDataLoss: boolean;
}
interface MoveActionsContextValue {
  submit(input: ExplorerMoveInput): void;
  moveEntries(input: MoveEntriesInput): Promise<void>;
  trackMigration(migrationID: string): Promise<void>;
}

const MoveActionsContext = createContext<MoveActionsContextValue>();
const MoveActionsProvider: ParentComponent = (props) => {
  const { content } = useWorkspace();
  const notify = useNotify();
  const [pendingMove, setPendingMove] = createSignal<ExplorerMoveInput | null>(null);
  const [confirmingMove, setConfirmingMove] = createSignal(false);
  const trackMigration = async (migrationID: string) => {
    while (true) {
      const details = await client.schemaMigrations.get({ id: migrationID });

      if (details.status === "completed") return;

      if (details.status === "failed") {
        throw new Error(details.error || "Schema migration failed");
      }

      await new Promise((resolve) => window.setTimeout(resolve, 750));
    }
  };
  const moveEntries = async (input: MoveEntriesInput) => {
    const orders = content.entries.getDropOrders(input);

    for (const [index, id] of input.entryIDs.entries()) {
      const result = await content.entries.update({
        entryID: id,
        updates: { collectionID: input.collectionID ?? undefined, order: orders[index] },
        confirmedDataLoss: input.confirmedDataLoss
      });

      if (result?.migrationID) await trackMigration(result.migrationID);
    }
  };
  const hasMoveAccess = (input: ExplorerMoveInput) => {
    const canMoveEntries = input.entryIDs.every((entryID) => {
      const collectionID = content.entries.get({ entryID })?.collectionID ?? null;

      return (
        content.canEntry(collectionID, "entry:move") &&
        !content.hasActiveSchemaMigration(collectionID)
      );
    });
    const canMoveCollections = input.collectionIDs.every((collectionID) => {
      return (
        content.canCollection(collectionID, "collection:move") &&
        !content.hasActiveSchemaMigration(collectionID, true)
      );
    });
    const canAcceptEntries =
      input.entryIDs.length === 0 ||
      (content.canEntry(input.parentID, "entry:create") &&
        !content.hasActiveSchemaMigration(input.parentID));
    const canAcceptCollections =
      input.collectionIDs.length === 0 ||
      (content.canCollection(input.parentID, "collection:create-child") &&
        !content.hasActiveSchemaMigration(input.parentID));

    return canMoveEntries && canMoveCollections && canAcceptEntries && canAcceptCollections;
  };
  const submit = (input: ExplorerMoveInput) => {
    if (!hasMoveAccess(input)) return;

    if (requiresSchemaMoveConfirmation(content, input)) {
      setPendingMove(input);

      return;
    }

    void input
      .execute(false)
      .then(() => input.onCompleted?.())
      .catch((error) => {
        if (isSchemaMoveConfirmationRequired(error)) {
          setPendingMove(input);

          return;
        }

        console.error(error);
        notify({ type: "error", text: "Failed to move content" });
      });
  };
  const confirmMove = () => {
    const move = pendingMove();

    if (!move || confirmingMove()) return;

    setConfirmingMove(true);
    setPendingMove(null);
    void move
      .execute(true)
      .then(() => move.onCompleted?.())
      .catch((error) => {
        console.error(error);
        notify({ type: "error", text: "Failed to move content" });
      })
      .finally(() => setConfirmingMove(false));
  };

  return (
    <MoveActionsContext.Provider value={{ submit, moveEntries, trackMigration }}>
      {props.children}
      <ExplorerMoveDialogs
        confirming={confirmingMove()}
        move={pendingMove()}
        onCancel={() => setPendingMove(null)}
        onConfirm={confirmMove}
      />
    </MoveActionsContext.Provider>
  );
};
const useMoveActions = () => useContext(MoveActionsContext)!;

export { MoveActionsProvider, useMoveActions };
