import { useTree } from "@andesine/components/tree";
import {
  batch,
  createContext,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type ParentComponent,
  Show,
  useContext
} from "solid-js";

interface ExplorerLazyItemsProps {
  container: HTMLElement | null;
}
interface ExplorerLazyItemProps {
  id: string;
  label?: string;
}

type ObserveLazyItem = (element: Element, onVisible: () => void) => void;

const LazyItemsContext = createContext<ObserveLazyItem>();

/** Shares one observer of the scroll container between the lazy items. */
const ExplorerLazyItems: ParentComponent<ExplorerLazyItemsProps> = (props) => {
  const callbacks = new Map<Element, () => void>();

  let observer: IntersectionObserver | undefined;

  const stopObserving = (element: Element) => {
    observer?.unobserve(element);
    callbacks.delete(element);
  };
  const observe: ObserveLazyItem = (element, onVisible) => {
    observer ??= new IntersectionObserver(
      (entries) => {
        batch(() => {
          for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;

            callbacks.get(target)?.();
            stopObserving(target);
          }
        });
      },
      { root: props.container, rootMargin: "400px 0px" }
    );
    callbacks.set(element, onVisible);
    observer.observe(element);
    onCleanup(() => stopObserving(element));
  };

  onCleanup(() => observer?.disconnect());

  return <LazyItemsContext.Provider value={observe}>{props.children}</LazyItemsContext.Provider>;
};
/** Shows only the label of a row and renders the rest once it's near the visible area, or being renamed. */
const ExplorerLazyItem: ParentComponent<ExplorerLazyItemProps> = (props) => {
  const observe = useContext(LazyItemsContext)!;
  const [{ isRenaming }] = useTree();
  const [visible, setVisible] = createSignal(false);

  let element!: HTMLDivElement;

  // Stays rendered, as removing a row would end its drag, rename or open menu.
  const rendered = createMemo<boolean>(
    (previous) => previous || visible() || isRenaming(props.id),
    false
  );

  onMount(() => observe(element, () => setVisible(true)));

  return (
    <div ref={element} class="min-h-7.5" data-lazy-item={props.id}>
      <Show
        when={rendered()}
        fallback={
          <div class="truncate pl-7.75 text-row leading-7.5 font-medium">{props.label}</div>
        }
      >
        {props.children}
      </Show>
    </div>
  );
};

export { ExplorerLazyItem, ExplorerLazyItems };
