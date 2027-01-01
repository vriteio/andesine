import { Dropdown, useDropdown } from "@andesine/components";
import { onCleanup, onMount, type ParentComponent } from "solid-js";

interface MobilePanelSheetProps {
  title: string;
  opened: boolean;
  setOpened(opened: boolean): void;
  /** The explorer is taller, and its content doesn't drag the sheet. */
  explorer: boolean;
}

// The bottom navigation's panel sheet; it closes when a link or an entry in it opens.
const MobilePanelSheet: ParentComponent<MobilePanelSheetProps> = (props) => {
  const { closeMobileDropdowns } = useDropdown();

  onMount(() => {
    const closeOnNavigation = (event: MouseEvent): void => {
      const target = event.target;
      const navigationTarget =
        target instanceof Element && target.closest('a, [data-explorer-item="entry"]');
      const menuTriggerTarget =
        target instanceof Element && target.closest("[data-explorer-menu-trigger]");
      const renameTarget = target instanceof Element && target.closest("[data-tree-rename]");
      const mobilePanelTarget = target instanceof Element && target.closest("[data-mobile-panel]");
      const staysOpen = menuTriggerTarget || renameTarget;

      // With the sheets below it, e.g. the account menu it opened from.
      if (navigationTarget && mobilePanelTarget && !staysOpen) closeMobileDropdowns();
    };

    document.addEventListener("click", closeOnNavigation, true);
    onCleanup(() => document.removeEventListener("click", closeOnNavigation, true));
  });

  return (
    <Dropdown
      title={props.title}
      class="absolute md:hidden"
      anchorPoint={{ x: 0, y: 0 }}
      mobileSheetDragFromContent={!props.explorer}
      opened={props.opened}
      setOpened={props.setOpened}
      cardProps={{ style: { "min-height": props.explorer ? "50dvh" : undefined } }}
      portal
    >
      <div data-mobile-panel class="flex min-h-0 w-full flex-1 flex-col">
        {props.children}
      </div>
    </Dropdown>
  );
};

export { MobilePanelSheet };
