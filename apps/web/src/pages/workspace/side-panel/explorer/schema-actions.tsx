import type { CommentProposal } from "@andesine/contracts/entities";
import { isSchemaRemoval } from "@andesine/editor/prompt";
import { useNavigate, useParams } from "@solidjs/router";
import { createMutation } from "@tanstack/solid-query";
import { createContext, type ParentComponent, createSignal, useContext } from "solid-js";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import {
  type SchemaAction,
  type SchemaCollection,
  SchemaConfirmationDialog
} from "../../schema-confirmation-dialog";

interface SchemaRemovalTarget {
  collectionID: string;
  collectionName: string;
  schemaID: string;
}
interface SchemaConfirmationRequest {
  action: SchemaAction;
  collections: SchemaCollection[];
  resolve(confirmed: boolean): void;
}
interface SchemaActionsContextValue {
  remove(target: SchemaRemovalTarget): void;
  confirmProposal(proposal: CommentProposal): Promise<boolean>;
}

const SchemaActionsContext = createContext<SchemaActionsContextValue>();
const SchemaActionsProvider: ParentComponent = (props) => {
  const navigate = useNavigate();
  const params = useParams<{ slug?: string; workspaceID?: string }>();
  const { content } = useWorkspace();
  const notify = useNotify();
  const [removal, setRemoval] = createSignal<SchemaRemovalTarget | null>(null);
  const [request, setRequest] = createSignal<SchemaConfirmationRequest | null>(null);
  const removalCollections = () => {
    const target = removal();

    return target ? [{ id: target.collectionID, name: target.collectionName }] : [];
  };
  const removeMutation = createMutation(() => ({
    mutationFn: (target: SchemaRemovalTarget) => content.schemas.delete(target.schemaID),
    onSuccess: (result, target) => {
      setRemoval(null);

      if (params.slug === target.schemaID) {
        navigate(`/${params.workspaceID || ""}`);
      }

      if (!result.migrationID) notify({ type: "success", text: "Schema removed" });
    },
    onError: (error) => {
      console.error(error);
      notify({
        type: "error",
        text: error instanceof Error ? error.message : "Failed to remove schema"
      });
    }
  }));
  const remove = (target: SchemaRemovalTarget) => {
    if (!removeMutation.isPending && !content.hasActiveSchemaMigration(target.collectionID, true)) {
      setRemoval(target);
    }
  };
  const closeRemoval = () => {
    if (!removeMutation.isPending) setRemoval(null);
  };
  const confirmProposal = async ({ changes }: CommentProposal): Promise<boolean> => {
    const schemaChanges = changes.filter(({ tool, done }) => tool === "set_schema" && !done);

    if (!schemaChanges.length) return true;

    return new Promise((resolve) => {
      setRequest({
        action: schemaChanges.every(isSchemaRemoval) ? "remove" : "apply",
        collections: schemaChanges.map(({ item, title }) => {
          const collection = item && content.collections.get({ collectionID: item.id });

          return { id: item?.id ?? title, name: collection?.name ?? item?.path ?? title };
        }),
        resolve
      });
    });
  };
  const answerRequest = (confirmed: boolean) => {
    request()?.resolve(confirmed);
    setRequest(null);
  };

  return (
    <SchemaActionsContext.Provider value={{ remove, confirmProposal }}>
      {props.children}
      <SchemaConfirmationDialog
        action="remove"
        collections={removalCollections()}
        opened={Boolean(removal())}
        loading={removeMutation.isPending}
        onConfirm={() => {
          const target = removal();

          if (target && !content.hasActiveSchemaMigration(target.collectionID, true)) {
            removeMutation.mutate(target);
          }
        }}
        onClose={closeRemoval}
      />
      <SchemaConfirmationDialog
        action={request()?.action ?? "apply"}
        collections={request()?.collections ?? []}
        opened={Boolean(request())}
        onConfirm={() => answerRequest(true)}
        onClose={() => answerRequest(false)}
      />
    </SchemaActionsContext.Provider>
  );
};
const useSchemaActions = () => useContext(SchemaActionsContext)!;

export { SchemaActionsProvider, useSchemaActions };
export type { SchemaRemovalTarget };
