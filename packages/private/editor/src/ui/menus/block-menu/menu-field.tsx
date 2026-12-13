import { createSignal, onCleanup, onMount } from "solid-js";

interface MenuFieldProps {
  label: string;
  placeholder: string;
  value(): string;
  commit(value: string): void;
}

/** A block menu text field that wraps and grows; saves on Enter, blur, or menu close. */
const MenuField = (props: MenuFieldProps) => {
  const [value, setValue] = createSignal(props.value());

  let committedValue = value();
  let textarea!: HTMLTextAreaElement;

  const resize = () => {
    // The class height is the input's; it grows only for text that overflows it.
    textarea.style.height = "";
    if (textarea.scrollHeight > textarea.clientHeight) {
      textarea.style.height = `${textarea.scrollHeight}px`;
    }
  };
  const commit = () => {
    const nextValue = value();

    if (nextValue === committedValue) return;
    if (nextValue !== props.value()) props.commit(nextValue);

    committedValue = nextValue;
  };

  onMount(resize);
  // A closing menu removes the field without a blur.
  onCleanup(commit);

  return (
    <label class="group flex w-full min-w-0 flex-col gap-1 p-1 text-xs">
      <span class="leading-[1] text-base-400 group-focus-within:text-base-500">{props.label}</span>
      <textarea
        ref={textarea}
        class="h-7 w-full min-w-0 resize-none overflow-hidden rounded-lg bg-base-50 px-2 py-1 text-[16px] leading-5 text-base-700 shadow-md shadow-gray-900/8 dark:shadow-black/40 outline outline-1 -outline-offset-1 outline-base-200 ring-offset-1 placeholder:opacity-50 focus:bg-base-100 dark:focus:bg-base-150 focus:outline-1 md:text-sm"
        rows={1}
        maxLength={2000}
        placeholder={props.placeholder}
        value={value()}
        onInput={(event) => {
          // One line of text: pasted line breaks become spaces.
          setValue(event.currentTarget.value.replace(/\r?\n/g, " "));
          resize();
        }}
        onFocus={resize}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Enter" || event.key === "Escape") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    </label>
  );
};

export { MenuField };
