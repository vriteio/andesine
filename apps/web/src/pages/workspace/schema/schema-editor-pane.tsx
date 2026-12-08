import { useNavigate, useParams } from "@solidjs/router";
import { type Component, createMemo } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { CollaborativeEditorPane } from "../editor/collaborative-editor-pane";
import { createEditorPeople } from "../editor/people";

const SchemaEditorPane: Component = () => {
  const params = useParams<{ slug?: string; workspaceID?: string }>();
  const navigate = useNavigate();
  const { content, currentSession, currentWorkspace } = useWorkspace();
  const selectedSchemaID = () => params.slug;
  const schema = createMemo(() => {
    const schemaID = selectedSchemaID();

    return schemaID ? content.schemasCollection().findOne({ id: schemaID }) : null;
  });
  const editable = () => {
    const collectionID = schema()?.collectionID;

    return Boolean(
      !content.offline() &&
      !content.syncing() &&
      collectionID &&
      !content.hasActiveSchemaMigration(collectionID, true) &&
      content.canCollection(collectionID, "collection:update")
    );
  };
  const collection = () => {
    const collectionID = schema()?.collectionID;

    return collectionID ? content.collections.get({ collectionID }) : null;
  };
  const title = () => `${collection()?.name || "Collection"} (schema)`;
  // Initial values of people properties can be anyone.
  const people = createEditorPeople();
  const workspaceID = () => params.workspaceID || currentWorkspace()?.id || "unknown";

  return (
    <CollaborativeEditorPane
      documentID={selectedSchemaID()}
      availableDocumentID={schema()?.id}
      editable={editable()}
      mode="schema"
      people={people}
      staticTitle={title()}
      loading={content.loading()}
      workspaceID={workspaceID()}
      user={currentSession()?.user}
      resourceLabel="schema"
      emptyTitle="No schema open"
      emptyDescription="Select a schema in the explorer to start editing."
      notFoundTitle="Schema not found"
      notFoundDescription="The schema was removed, or you don't have access to it."
      onBack={() => navigate(`/${workspaceID()}`)}
    />
  );
};

export { SchemaEditorPane };
