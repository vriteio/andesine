import { MAX_COLLECTION_GRANTS } from "@andesine/contracts/limits";
import { type Component } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { useDelegationPermissions } from "#web/lib/policy/delegation";
import type { Role } from "#web/lib/api";
import { AccessSection } from "../../collection/access-section";
import { CollectionTreeField } from "../webhook/collection-tree-field";

interface CollectionGrant {
  collectionID: string;
  roleID: string;
}
interface CollectionGrantsProps {
  nested?: boolean;
  label?: string;
  description: string;
  restrictedOnly?: boolean;
  standardOnly?: boolean;
  /** Only roles' content and comments permissions apply. */
  guests?: boolean;
  /** Grants saved in another field, counted toward the limit. */
  otherGrantCount?: number;
  grants: CollectionGrant[];
  loading: boolean;
  disabled?: boolean;
  ready: boolean;
  roles: Role[];
  setGrants(grants: CollectionGrant[]): void;
}

type WorkspaceContent = ReturnType<typeof useWorkspace>["content"];

const RESTRICTED_ACCESS = new Set(["restricted_collections", "read:restricted_collections"]);

const CollectionGrants: Component<CollectionGrantsProps> = (props) => {
  const { content } = useWorkspace();
  const { canGrantRole } = useDelegationPermissions();
  // Granted roles stay listed, so their names show.
  const grantRoles = () => {
    const grantedRoleIDs = new Set(props.grants.map(({ roleID }) => roleID));

    return props.roles.filter((role) => {
      return role.baseRole !== "admin" && (canGrantRole(role) || grantedRoleIDs.has(role.id));
    });
  };
  // Keeps a row's current role, so its name shows.
  const getRoles = (collectionID: string) => {
    return grantRoles().filter((role) => {
      return (
        role.id === roleIDs()[collectionID] || canUseRole(content, role, collectionID, props.guests)
      );
    });
  };
  const getDefaultRoleID = (collectionID: string) => {
    const roles = grantRoles().filter((role) => {
      return canUseRole(content, role, collectionID, props.guests);
    });

    return (roles.find((role) => role.baseRole === "viewer") ?? roles[0])?.id;
  };
  const roleIDs = () => {
    return Object.fromEntries(
      props.grants.map(({ collectionID, roleID }) => [collectionID, roleID])
    );
  };
  const toPrincipal = (collectionID: string) => ({
    id: collectionID,
    icon: "i-material-symbols:folder-rounded",
    label: content.collections.get({ collectionID })?.name ?? "Collection",
    detail: ""
  });
  const setRole = (ids: string[], roleID?: string) => {
    const others = props.grants.filter(({ collectionID }) => !ids.includes(collectionID));

    props.setGrants([
      ...others,
      ...(roleID ? ids.map((collectionID) => ({ collectionID, roleID })) : [])
    ]);
  };
  const setRoots = (roots: string[]) => {
    props.setGrants(
      roots.flatMap((collectionID) => {
        const existingRoleID = roleIDs()[collectionID] ?? getDefaultRoleID(collectionID);

        return existingRoleID ? [{ collectionID, roleID: existingRoleID }] : [];
      })
    );
  };

  return (
    <AccessSection
      label="Access control"
      nested={props.nested}
      settingLabel={props.label ?? "Collection access"}
      description={props.description}
      emptyText="No collections"
      emptyIcon="i-material-symbols:folder-rounded"
      assigned={props.grants.map(({ collectionID }) => toPrincipal(collectionID))}
      unassigned={[]}
      roleIDs={roleIDs()}
      pendingIDs={props.loading ? props.grants.map(({ collectionID }) => collectionID) : []}
      roles={grantRoles()}
      getRoles={getRoles}
      // Names come from the browser-only collections, so rows wait for them.
      ready={props.ready && !content.loading()}
      disabled={props.loading || Boolean(props.disabled)}
      control={
        <CollectionTreeField
          independent
          restrictedOnly={props.restrictedOnly}
          standardOnly={props.standardOnly}
          maxSelected={MAX_COLLECTION_GRANTS - (props.otherGrantCount ?? 0)}
          disabled={props.loading || Boolean(props.disabled)}
          restrictedContent={false}
          scope={{ mode: "selected", roots: props.grants.map(({ collectionID }) => collectionID) }}
          setScope={(scope) => setRoots(scope.mode === "selected" ? scope.roots : [])}
        />
      }
      onUpdate={setRole}
    />
  );
};

const canUseRole = (
  content: WorkspaceContent,
  role: Role,
  collectionID: string,
  guests = false
): boolean => {
  const canEdit =
    !role.permissions.includes("content") || content.canEntry(collectionID, "entry:update");
  const canPublish =
    guests ||
    !role.permissions.includes("publishing") ||
    content.canCollection(collectionID, "collection:set-publishing");
  const canComment =
    !role.permissions.includes("comments") || content.canEntry(collectionID, "comment:create");
  const canShare =
    guests ||
    !role.permissions.includes("sharing") ||
    content.canEntry(collectionID, "entry:share");

  return canEdit && canPublish && canComment && canShare;
};
const useIsRestrictedGrant = () => {
  const { content } = useWorkspace();

  return ({ collectionID }: CollectionGrant) => content.collections.isRestricted({ collectionID });
};
const useHasRestrictedCollections = () => {
  const { content } = useWorkspace();

  return () => {
    return (
      !content.loading() &&
      content
        .collectionsCollection()
        .find()
        .fetch()
        .some(({ id }) => content.collections.isRestrictionRoot({ collectionID: id }))
    );
  };
};
/** Whether a role sees every restricted collection, so it needs no restricted grants. */
const accessesAllRestricted = (role: Role): boolean => {
  return (
    role.baseRole === "admin" ||
    role.permissions.some((permission) => RESTRICTED_ACCESS.has(permission))
  );
};
/** Compares grant lists regardless of their order. */
const toGrantKeys = (grants: CollectionGrant[]): string => {
  return grants
    .map(({ collectionID, roleID }) => `${collectionID}:${roleID}`)
    .sort()
    .join(",");
};

export {
  accessesAllRestricted,
  canUseRole,
  CollectionGrants,
  toGrantKeys,
  useHasRestrictedCollections,
  useIsRestrictedGrant
};
export type { CollectionGrant };
