import { createNotifier, NotificationStack } from "@andesine/web/landing";
import type { Component } from "solid-js";

// Islands don't share a context, so they all notify through one module-level notifier.
const notifier = createNotifier();
const notify = notifier.notify;
const Notifications: Component = () => <NotificationStack notifier={notifier} />;

export { notify, Notifications };
