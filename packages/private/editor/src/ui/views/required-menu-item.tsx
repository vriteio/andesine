import { Checkbox, type MenuItem } from "@andesine/components";

const createCheckboxMenuItem = (
  label: string,
  checked: boolean,
  setChecked: (value: boolean) => void
) => {
  return {
    label,
    icon: () => (
      <span class="pointer-events-none flex">
        <Checkbox checked={checked} controlClass="!h-4.5 !w-4.5" iconClass="!h-3.5 !w-3.5" />
      </span>
    ),
    closeOnSelect: false,
    onClick: () => setChecked(!checked)
  } satisfies MenuItem;
};
/** Toggles whether a schema field is required; entries can leave out the others. */
const createRequiredMenuItem = (required: boolean, setRequired: (value: boolean) => void) => {
  return createCheckboxMenuItem("Required", required, setRequired);
};

export { createCheckboxMenuItem, createRequiredMenuItem };
