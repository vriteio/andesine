import { isArrayPropertyType } from "@andesine/document";
import {
  Checkbox,
  Combobox,
  DatePicker,
  Dropdown,
  IconButton,
  Input,
  Select,
  TagList
} from "@andesine/components";
import clsx from "clsx";
import { createMediaQuery } from "@solid-primitives/media";
import { createEffect, createSignal, Match, Switch, type JSX } from "solid-js";
import type { UpdateAttributesOptions } from "#editor/lib";
import { usePeople } from "#editor/ui/people";
import type { PropertyAttrs } from "./menu";
import { PlainTextInput } from "./plain-text-input";

interface PropertyValueProps {
  attrs: PropertyAttrs;
  disabled?: boolean;
  initialValue?: boolean;
  selected: boolean;
  selectProperty(): void;
  updateAttributes(attributes: Partial<PropertyAttrs>, options?: UpdateAttributesOptions): void;
}

const RESTING_INPUT_OVERRIDES =
  "!bg-transparent !outline-transparent !shadow-none media-mouse:hover:!bg-base-0 media-mouse:hover:!outline-base-200 media-mouse:hover:!shadow-md focus:!bg-base-100 focus:!outline-base-200 focus:!shadow-md";
const RESTING_CONTROL_OVERRIDES =
  "!outline-transparent !bg-transparent !shadow-none media-mouse:hover:!outline-base-200 media-mouse:hover:!bg-base-100 media-mouse:hover:!shadow-md focus-visible:!outline-base-200 focus-visible:!bg-base-100 focus-visible:!shadow-md data-[state=open]:!outline-base-200 data-[state=open]:!bg-base-100 data-[state=open]:!shadow-md";

const PropertyValue = (props: PropertyValueProps): JSX.Element => {
  const [inputValue, setInputValue] = createSignal("");
  const [multiSelectOptionsPlacement, setMultiSelectOptionsPlacement] = createSignal<
    "bottom" | "top"
  >("bottom");
  const md = createMediaQuery("(min-width: 768px)");
  const people = usePeople();
  const isPeople = () => props.attrs.type === "people";
  const isMultiple = () => isArrayPropertyType(props.attrs.type, props.attrs.multiple);
  const stringValue = (): string => {
    // Content from the API, e.g. in versions, can hold numbers.
    const value: unknown = props.attrs.value;

    return typeof value === "string" || typeof value === "number" ? String(value) : "";
  };
  const multiSelectValues = (): string[] => {
    const value = props.attrs.value;

    return Array.isArray(value) ? value : [];
  };
  const getLabel = (value: string) => {
    return isPeople() ? (people()?.get(value)?.name ?? "Unknown") : value;
  };
  const getIcon = (value: string) => {
    if (!isPeople()) return undefined;

    const image = people()?.get(value)?.image;

    return image
      ? () => <img src={image} alt="" class="!my-0 h-full w-full rounded object-cover" />
      : "i-lucide:circle-user";
  };
  // People who can't be picked, e.g. without access, still show when set.
  const choices = () => {
    if (!isPeople()) return props.attrs.options.map((option) => ({ label: option, value: option }));

    const listedIDs = (people()?.list?.() ?? [])
      .filter(({ assistant }) => !assistant)
      .map(({ id }) => id);
    const setIDs = [...multiSelectValues(), stringValue()].filter(Boolean);

    return [...new Set([...listedIDs, ...setIDs])].map((id) => ({
      icon: getIcon(id),
      label: getLabel(id),
      value: id
    }));
  };
  const availableMultiSelectOptions = () => {
    const values = multiSelectValues();

    return choices().filter((option) => !values.includes(option.value));
  };
  const addMultiSelectValue = (value: string) => {
    if (multiSelectValues().includes(value)) return;

    props.updateAttributes({ value: [...multiSelectValues(), value] });
  };
  const toggleCheckbox = (event: MouseEvent) => {
    event.preventDefault();
    props.updateAttributes({ value: props.attrs.value !== true }, { select: true });
  };
  const updateMultiSelectOptionsPlacement = (placement: string) => {
    setMultiSelectOptionsPlacement(placement.startsWith("top") ? "top" : "bottom");
  };
  const commitInputValue = () => props.updateAttributes({ value: inputValue() });

  createEffect(() => {
    setInputValue(stringValue());
  });

  return (
    <Switch>
      <Match when={props.attrs.type === "text"}>
        <PlainTextInput
          class={!props.selected ? RESTING_INPUT_OVERRIDES : undefined}
          value={stringValue()}
          disabled={props.disabled}
          placeholder={props.initialValue ? "Initial text" : undefined}
          onConfirm={(value) => props.updateAttributes({ value })}
        />
      </Match>
      <Match when={props.attrs.type === "number"}>
        <Input
          type="number"
          placeholder={props.initialValue ? "Initial number" : "Enter number"}
          disabled={props.disabled}
          class={clsx("w-full min-w-0", !props.selected && RESTING_INPUT_OVERRIDES)}
          value={inputValue()}
          setValue={setInputValue}
          onConfirm={commitInputValue}
        />
      </Match>
      <Match when={props.attrs.type === "checkbox"}>
        <div
          class={clsx(
            "group/property-value relative flex items-center w-full cursor-pointer rounded-lg px-1.5 py-1.25 focus-visible:outline-none",
            props.disabled && "pointer-events-none"
          )}
          data-property-checkbox-value
          onClick={toggleCheckbox}
          onPointerDown={(event) => {
            event.preventDefault();
            props.selectProperty();
          }}
        >
          <div class="pointer-events-none absolute inset-0 rounded-lg bg-gradient-to-r from-base-100 opacity-0 transition-opacity media-mouse:group-hover/property-value:opacity-100" />
          <span class="relative z-1">
            <Checkbox
              checked={props.attrs.value === true}
              disabled={props.disabled}
              setChecked={(value) => props.updateAttributes({ value }, { select: true })}
            />
          </span>
        </div>
      </Match>
      <Match when={props.attrs.type === "date"}>
        <DatePicker
          class="w-full"
          showCalendarIcon={false}
          disabled={props.disabled}
          triggerClass={!props.selected ? RESTING_CONTROL_OVERRIDES : undefined}
          value={stringValue()}
          setValue={(value) => props.updateAttributes({ value })}
        />
      </Match>
      <Match when={props.attrs.type === "url"}>
        <Input
          type="url"
          placeholder={props.initialValue ? "Initial URL" : "https://example.com"}
          disabled={props.disabled}
          class={clsx("w-full min-w-0", !props.selected && RESTING_INPUT_OVERRIDES)}
          value={inputValue()}
          setValue={setInputValue}
          onConfirm={commitInputValue}
        />
      </Match>
      <Match when={props.attrs.type === "select" || (isPeople() && !isMultiple())}>
        <Select
          class="w-full"
          triggerClass={!props.selected ? RESTING_CONTROL_OVERRIDES : undefined}
          title="Select property value"
          disabled={props.disabled}
          placeholder={props.initialValue ? "Select initial value" : "Select"}
          options={choices()}
          portal={false}
          positioningStrategy="absolute"
          value={stringValue()}
          setValue={(value) => props.updateAttributes({ value })}
        />
      </Match>
      <Match when={isMultiple()}>
        <div class="flex w-full min-w-0 flex-col gap-2">
          <Dropdown
            class="w-full"
            offset={{ mainAxis: 2, crossAxis: 7 }}
            placement="bottom-start"
            onPlacementChange={updateMultiSelectOptionsPlacement}
            portal={false}
            positioningStrategy="absolute"
            sameWidth
            disabled={props.disabled}
            cardProps={{
              class:
                "w-full md:w-[calc(100%-0.875rem)] md:border-0 md:!bg-transparent md:p-0 md:!shadow-none md:[&>div]:overflow-visible"
            }}
            trigger={(dropdown) => (
              <div
                role="button"
                tabindex={props.disabled ? -1 : 0}
                aria-disabled={props.disabled}
                class={clsx(
                  "group/property-value relative flex w-full min-w-0 cursor-pointer items-start gap-1 rounded-lg py-1.25 px-1.5 focus-visible:bg-base-100 dark:focus-visible:bg-base-150 focus-visible:outline-none",
                  props.disabled && "pointer-events-none"
                )}
                onClick={props.selectProperty}
                onKeyDown={(event) => {
                  if (["Enter", " "].includes(event.key)) {
                    event.preventDefault();
                    props.selectProperty();
                  }
                }}
              >
                <span
                  class={clsx(
                    "pointer-events-none absolute inset-0 rounded-lg bg-gradient-to-r from-base-100 opacity-0 transition-opacity",
                    !dropdown.opened && "media-mouse:group-hover/property-value:opacity-100"
                  )}
                />
                <TagList
                  class="relative z-1 flex-1"
                  disabled={props.disabled}
                  values={multiSelectValues()}
                  getIcon={getIcon}
                  getLabel={getLabel}
                  setValues={(value) => props.updateAttributes({ value })}
                >
                  <IconButton
                    class={clsx(
                      "shrink-0",
                      multiSelectValues().length > 0 ? "p-0.75" : "py-0.5 px-0.75"
                    )}
                    icon="i-lucide:plus"
                    disabled={props.disabled}
                    iconProps={{ class: "h-4.5 w-4.5" }}
                    label={
                      multiSelectValues().length > 0
                        ? undefined
                        : () => (
                            <span class="px-0.5 text-sm">
                              {props.initialValue ? "Add initial value" : "Add value"}
                            </span>
                          )
                    }
                  />
                </TagList>
              </div>
            )}
          >
            <div class="flex w-full min-w-0 flex-col gap-2 px-1 pb-1.5 md:px-0 md:pb-0">
              <div class="flex w-full min-w-0 flex-col md:hidden">
                <span class="mb-1 text-xs leading-[1] text-base-400">
                  {props.attrs.label || "Property"}
                </span>
                <TagList
                  values={multiSelectValues()}
                  getIcon={getIcon}
                  getLabel={getLabel}
                  setValues={(value) => props.updateAttributes({ value })}
                />
                <hr class="my-0.5 h-px bg-base-200" />
              </div>
              <Combobox
                class="w-full min-w-0 md:[&>label]:hidden"
                inlineOptions
                label={props.initialValue ? "Add initial value" : "Add value"}
                options={availableMultiSelectOptions()}
                optionsPlacement={md() ? multiSelectOptionsPlacement() : "bottom"}
                placeholder={props.initialValue ? "Select initial value" : "Select value"}
                portal={false}
                surfaceClass="!bg-base-50 md:!bg-base-0"
                setValue={addMultiSelectValue}
              />
            </div>
          </Dropdown>
        </div>
      </Match>
    </Switch>
  );
};

export { PropertyValue };
