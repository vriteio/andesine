import { useNavigate } from "@solidjs/router";
import { useClipboard } from "#web/context/clipboard";
import { useNotify } from "#web/context/notifications";
import { useWorkspace } from "#web/context/workspace";
import { useCanManageGuests } from "#web/lib/policy/guests";

interface CollectionAccess {
  restricted: boolean;
  canManage: boolean;
  canRestrict: boolean;
}

const useContentActions = () => {
  const { copyText } = useClipboard();
  const notify = useNotify();
  const navigate = useNavigate();
  const { content, currentWorkspace, workspaceID } = useWorkspace();
  const canManageGuests = useCanManageGuests();
  const getTemplatesID = () => content.collections.getBuiltInID({ name: ".Templates" });
  const copyID = (id: string) => {
    void copyText(id, {
      success: "ID copied to clipboard",
      fallback: { title: "Copy ID manually" }
    });
  };
  const canSaveAsTemplate = (entryID: string): boolean => {
    const entry = content.entries.get({ entryID });
    const templatesID = getTemplatesID();

    return Boolean(
      entry &&
      templatesID &&
      !content.collections.getBuiltInName({ collectionID: entry.collectionID ?? null }) &&
      content.canEntry(templatesID, "entry:create")
    );
  };
  const saveAsTemplate = (entryID: string) => {
    const template = content.entries.create({
      collectionID: getTemplatesID(),
      templateID: entryID
    });

    if (template) notify({ type: "success", text: `Saved to templates as ${template.name}` });
  };
  const addSchema = async (collectionID: string) => {
    try {
      const schema = await content.schemas.create(collectionID);

      navigate(`/${workspaceID()}/${schema.id}`);
    } catch (error) {
      console.error(error);
      notify({ type: "error", text: "Failed to add schema" });
    }
  };
  const getAccess = (collectionID: string): CollectionAccess => {
    const restricted = Boolean(content.collections.isRestrictionRoot({ collectionID }));
    const isPro = currentWorkspace()?.subscriptionPlan === "pro";
    const canAssignMembers =
      restricted &&
      isPro &&
      content.canCollection(collectionID, "collection:manage-restricted-access");

    return {
      restricted,
      // Guests can get access to any collection.
      canManage: canManageGuests() || canAssignMembers,
      canRestrict:
        (restricted || isPro) && content.canCollection(collectionID, "collection:set-restricted")
    };
  };
  const toggleRestricted = async (collectionID: string) => {
    const { restricted } = getAccess(collectionID);

    try {
      await content.collections.setRestricted({ collectionID, restricted: !restricted });
    } catch (error) {
      console.error(error);
      notify({
        type: "error",
        text: restricted ? "Failed to remove access restriction" : "Failed to restrict collection"
      });
    }
  };

  return {
    copyID,
    canSaveAsTemplate,
    saveAsTemplate,
    addSchema,
    getAccess,
    toggleRestricted
  };
};

export { useContentActions };
