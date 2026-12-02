import { type Component, Show } from "solid-js";
import type { Role } from "#web/lib/api";
import { SettingsSection } from "../settings-section";
import {
  type CollectionGrant,
  CollectionGrants,
  useHasRestrictedCollections,
  useIsRestrictedGrant
} from "./collection-grants";

interface GuestGrantsProps {
  grants: CollectionGrant[];
  loading: boolean;
  ready: boolean;
  roles: Role[];
  disabled?: boolean;
  setGrants(grants: CollectionGrant[]): void;
}

const GuestGrants: Component<GuestGrantsProps> = (props) => {
  const hasRestrictedCollections = useHasRestrictedCollections();
  const isRestrictedGrant = useIsRestrictedGrant();
  const standardGrants = () => props.grants.filter((grant) => !isRestrictedGrant(grant));
  const restrictedGrants = () => props.grants.filter(isRestrictedGrant);

  return (
    <SettingsSection label="Access control">
      <CollectionGrants
        nested
        guests
        description="The guest can access only these collections, with the set role"
        standardOnly
        grants={standardGrants()}
        otherGrantCount={restrictedGrants().length}
        loading={props.loading}
        ready={props.ready}
        roles={props.roles}
        disabled={props.disabled}
        setGrants={(grants) => props.setGrants([...restrictedGrants(), ...grants])}
      />
      <Show when={hasRestrictedCollections()}>
        <CollectionGrants
          nested
          guests
          label="Restricted collections"
          description="Restricted collections need their own grant, each with its own role"
          restrictedOnly
          grants={restrictedGrants()}
          otherGrantCount={standardGrants().length}
          loading={props.loading}
          ready={props.ready}
          roles={props.roles}
          disabled={props.disabled}
          setGrants={(grants) => props.setGrants([...standardGrants(), ...grants])}
        />
      </Show>
    </SettingsSection>
  );
};

export { GuestGrants };
