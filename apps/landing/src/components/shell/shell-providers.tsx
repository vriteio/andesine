import { DropdownProvider, ShortcutsProvider, TooltipProvider } from "@andesine/components";
import { type ParentComponent } from "solid-js";

// The app's providers, for its tooltips and menus; islands share no context.
const ShellProviders: ParentComponent = (props) => (
  <TooltipProvider>
    <DropdownProvider>
      <ShortcutsProvider>{props.children}</ShortcutsProvider>
    </DropdownProvider>
  </TooltipProvider>
);

export { ShellProviders };
