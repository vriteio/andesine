import type { PropertyAttrs } from "./menu";

const propertyTypeDetails = {
  "text": { icon: "i-lucide:text", label: "Text", value: "" },
  "number": { icon: "i-lucide:hash", label: "Number", value: "" },
  "checkbox": { icon: "i-lucide:toggle-right", label: "Checkbox", value: false },
  "date": { icon: "i-lucide:calendar", label: "Date", value: "" },
  "url": { icon: "i-lucide:link", label: "URL", value: "" },
  "select": { icon: "i-lucide:circle-chevron-down", label: "Select", value: "" },
  "multi-select": { icon: "i-lucide:list-collapse", label: "Multi-select", value: [] },
  "people": { icon: "i-lucide:users", label: "People", value: "" }
} satisfies Record<
  PropertyAttrs["type"],
  { icon: string; label: string; value: PropertyAttrs["value"] }
>;

export { propertyTypeDetails };
