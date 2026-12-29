import type { Component, JSX } from "solid-js";
import {
  ActionConfirmationDialog,
  type ConfirmationDialogAction
} from "#web/components/action-confirmation-dialog";

interface SchemaActionDetails extends Pick<ConfirmationDialogAction, "color" | "label"> {
  title: string;
  description: JSX.Element;
  icon: string;
  warning: string;
}
interface SchemaCollection {
  id: string;
  name: string;
}
interface SchemaConfirmationDialogProps {
  action: SchemaAction;
  collections: SchemaCollection[];
  opened: boolean;
  loading?: boolean;
  onConfirm(): void;
  onClose(): void;
}

type SchemaAction = "apply" | "remove";

const ACTION_DETAILS: Record<SchemaAction, SchemaActionDetails> = {
  apply: {
    title: "Save and apply schema?",
    description:
      "The schema will become active for this collection and its affected subcollections. Existing entries will be converted to match it.",
    icon: "i-tabler:pyramid",
    warning:
      "This migration can remove content. Removed content remains available through entry versions.",
    color: "primary",
    label: "Save & apply"
  },
  remove: {
    title: "Remove schema?",
    description:
      "If a parent schema becomes effective, entries in this collection tree will be converted to match it. Otherwise, schema enforcement will be disabled and entries will remain unchanged.",
    icon: "i-tabler:pyramid-off",
    warning:
      "A migration can remove content. Removed content remains available through entry versions.",
    color: "danger",
    label: "Remove schema"
  }
};

const SchemaConfirmationDialog: Component<SchemaConfirmationDialogProps> = (props) => {
  const details = () => ACTION_DETAILS[props.action];

  return (
    <ActionConfirmationDialog
      opened={props.opened}
      title={details().title}
      description={details().description}
      affected={props.collections.map(({ id, name }) => ({
        id,
        icon: details().icon,
        label: name
      }))}
      warning={details().warning}
      action={{
        color: details().color,
        label: details().label,
        loading: props.loading,
        onClick: () => props.onConfirm()
      }}
      onClose={() => props.onClose()}
    />
  );
};

export { SchemaConfirmationDialog };
export type { SchemaAction, SchemaCollection };
