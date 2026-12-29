import {
  type Component,
  createSignal,
  type ParentComponent,
  Show,
  useContext,
  createContext,
  For,
  createMemo,
  onCleanup,
  onMount
} from "solid-js";
import clsx from "clsx";
import { Card, IconButton, Spinner } from "@andesine/components";
import styles from "./notifications.module.scss";

interface NotificationData {
  type: "success" | "error" | "info" | "loading";
  text: string;
  description?: string;
  icon?: string;
  onOpen?(): void;
  promise?: Promise<unknown>;
}
interface NotificationProps extends NotificationData {
  onDismiss?(): void;
}
interface ActiveNotification extends NotificationData {
  id: number;
}
interface Notifier {
  notify(notification: NotificationData): void;
  /** Shows the notifications in `show`, starting with the queued ones; returns the disconnect function. */
  connect(show: (notification: NotificationData) => void): () => void;
}
interface NotificationStackProps {
  notifier: Notifier;
}

const OPEN_DURATION = 15_000;

const Notification: Component<NotificationProps> = (props) => (
  <Card
    color="contrast"
    class="relative flex p-0 justify-center items-center w-full rounded-xl transition-shadow duration-250 shadow-lg"
  >
    <div class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start w-full p-1 rounded-xl shadow-inner shadow-gray-900/8 dark:shadow-black/40">
      <Show
        when={props.type !== "loading"}
        fallback={<Spinner class="h-6 w-6 m-0.5" color="primary" />}
      >
        <div class="p-1 flex justify-center items-center">
          <div
            class={clsx(
              "h-5 w-5",
              props.icon,
              props.type === "success" && !props.icon && "text-green-500 i-lucide:circle-check",
              props.type === "error" && "text-red-500 i-lucide:circle-alert",
              props.type === "info" && "text-blue-500 i-lucide:info"
            )}
          />
        </div>
      </Show>
      <span
        class={clsx(
          "px-1 py-0.5 min-w-0 text-[16px] leading-6 md:text-base",
          props.description && "font-medium"
        )}
      >
        <Show when={props.onOpen} fallback={props.text}>
          {(open) => (
            <button
              type="button"
              class="after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:bg-base-500/10 media-mouse:hover:after:bg-base-500/5"
              onClick={() => {
                open()();
                props.onDismiss?.();
              }}
            >
              {props.text}
            </button>
          )}
        </Show>
      </span>
      <IconButton
        class="z-1"
        aria-label="Dismiss notification"
        variant="ghost"
        onClick={() => props.onDismiss?.()}
        icon="i-lucide:x"
      />
      <Show when={props.description}>
        <p
          class={clsx(
            "col-start-2 px-1 text-sm leading-5 text-base-500 mt-0.5 mb-1 break-words",
            props.onOpen && "line-clamp-2"
          )}
        >
          {props.description}
        </p>
      </Show>
    </div>
  </Card>
);
const NotificationsContext = createContext<Notifier>();
// Queues notifications until a stack connects.
const createNotifier = (): Notifier => {
  let show: ((notification: NotificationData) => void) | undefined;
  let queued: NotificationData[] = [];

  return {
    notify(notification) {
      if (show) show(notification);
      else queued.push(notification);
    },
    connect(nextShow) {
      show = nextShow;
      queued.forEach(nextShow);
      queued = [];

      return () => {
        show = undefined;
      };
    }
  };
};
const NotificationStack: Component<NotificationStackProps> = (props) => {
  const [notifications, setNotifications] = createSignal<ActiveNotification[]>([]);
  const [enteringIds, setEnteringIds] = createSignal(new Set<number>());
  const [dismissingIds, setDismissingIds] = createSignal(new Set<number>());
  const [hovered, setHovered] = createSignal(false);
  const [focused, setFocused] = createSignal(false);
  const [layoutVersion, setLayoutVersion] = createSignal(0);
  const notificationElements = new Map<number, HTMLDivElement>();
  const notificationTimers = new Map<number, number>();
  const removalTimers = new Map<number, number>();
  const animationFrames = new Set<number>();
  let nextNotificationId = 0;
  let container: HTMLDivElement | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let disposed = false;

  const expanded = createMemo(() => hovered() || focused());
  const getHeight = (notification: ActiveNotification): number => {
    layoutVersion();

    return notificationElements.get(notification.id)?.offsetHeight ?? 48;
  };
  const getBottomOffset = (index: number): number => {
    if (!expanded()) return Math.min(index, 2) * 8;

    return notifications()
      .slice(0, index)
      .reduce((offset, notification) => offset + getHeight(notification) + 8, 0);
  };
  const stackHeight = createMemo(() => {
    const activeNotifications = notifications();

    if (activeNotifications.length === 0) return 0;
    if (expanded()) {
      return activeNotifications.reduce(
        (height, notification, index) => height + getHeight(notification) + (index === 0 ? 0 : 8),
        0
      );
    }

    return (
      Math.max(...activeNotifications.map((notification) => getHeight(notification))) +
      Math.min(activeNotifications.length - 1, 2) * 8
    );
  });
  const dismiss = (id: number): void => {
    if (disposed || dismissingIds().has(id)) return;

    const notificationTimer = notificationTimers.get(id);

    if (notificationTimer !== undefined) window.clearTimeout(notificationTimer);
    notificationTimers.delete(id);
    setDismissingIds((ids) => new Set(ids).add(id));
    removalTimers.set(
      id,
      window.setTimeout(() => {
        setNotifications((notifications) => {
          return notifications.filter((notification) => notification.id !== id);
        });
        setDismissingIds((ids) => {
          const updatedIds = new Set(ids);

          updatedIds.delete(id);

          return updatedIds;
        });
        removalTimers.delete(id);
      }, 200)
    );
  };
  const show = (notification: NotificationData): void => {
    const activeNotification = {
      ...notification,
      id: nextNotificationId++
    };

    setEnteringIds((ids) => new Set(ids).add(activeNotification.id));
    setNotifications((notifications) => [activeNotification, ...notifications]);
    const firstFrame = window.requestAnimationFrame(() => {
      animationFrames.delete(firstFrame);
      const secondFrame = window.requestAnimationFrame(() => {
        animationFrames.delete(secondFrame);
        setEnteringIds((ids) => {
          const updatedIds = new Set(ids);

          updatedIds.delete(activeNotification.id);

          return updatedIds;
        });
      });
      animationFrames.add(secondFrame);
    });
    animationFrames.add(firstFrame);

    if (notification.promise) {
      void notification.promise.then(
        () => dismiss(activeNotification.id),
        () => dismiss(activeNotification.id)
      );
    } else {
      const readTime = notification.description ? 6000 : 3000;

      notificationTimers.set(
        activeNotification.id,
        window.setTimeout(
          () => dismiss(activeNotification.id),
          notification.onOpen ? OPEN_DURATION : readTime
        )
      );
    }
  };

  onMount(() => {
    onCleanup(props.notifier.connect(show));
    resizeObserver = new ResizeObserver(() => {
      setLayoutVersion((version) => version + 1);
    });
    notificationElements.forEach((element) => resizeObserver?.observe(element));
  });
  onCleanup(() => {
    disposed = true;
    resizeObserver?.disconnect();
    notificationTimers.forEach((timer) => window.clearTimeout(timer));
    removalTimers.forEach((timer) => window.clearTimeout(timer));
    animationFrames.forEach((frame) => window.cancelAnimationFrame(frame));
  });

  return (
    <div
      ref={container}
      class="fixed left-4 right-4 top-[calc(1rem+env(safe-area-inset-top,0px))] z-80 w-auto transition-[height] duration-200 md:bottom-6 md:left-auto md:right-6 md:top-auto md:w-92"
      data-notifications
      style={{ height: `${stackHeight()}px` }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusIn={() => setFocused(true)}
      onFocusOut={(event) => {
        if (!container?.contains(event.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <For each={notifications()}>
        {(notification, index) => (
          <div
            ref={(element) => {
              notificationElements.set(notification.id, element);
              resizeObserver?.observe(element);
              onCleanup(() => {
                resizeObserver?.unobserve(element);
                notificationElements.delete(notification.id);
              });
            }}
            class={clsx(
              styles.stackItem,
              "absolute bottom-0 left-0 w-full transition-all duration-200"
            )}
            style={{
              "z-index": `${notifications().length - index()}`,
              "bottom": `${getBottomOffset(index())}px`,
              "opacity":
                enteringIds().has(notification.id) || dismissingIds().has(notification.id)
                  ? "0"
                  : expanded() || index() < 3
                    ? "1"
                    : "0",
              "transform": [
                (enteringIds().has(notification.id) || dismissingIds().has(notification.id)) &&
                  "var(--notification-enter-translation)",
                `scale(${expanded() ? 1 : 1 - Math.min(index(), 2) * 0.04})`
              ]
                .filter(Boolean)
                .join(" ")
            }}
          >
            <Notification onDismiss={() => dismiss(notification.id)} {...notification} />
          </div>
        )}
      </For>
    </div>
  );
};
const NotificationsProvider: ParentComponent = (props) => {
  const notifier = createNotifier();

  return (
    <NotificationsContext.Provider value={notifier}>
      {props.children}
      <NotificationStack notifier={notifier} />
    </NotificationsContext.Provider>
  );
};
const useNotify = (): Notifier["notify"] => {
  return useContext(NotificationsContext)?.notify ?? (() => {});
};

export { createNotifier, NotificationsProvider, NotificationStack, useNotify };
export type { NotificationData, Notifier };
