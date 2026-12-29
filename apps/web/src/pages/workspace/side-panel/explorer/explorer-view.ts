import { createSignal } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { readCookie } from "#web/lib/cookies";

interface RevealedCollection {
  collectionID: string;
  entryID?: string;
}

const SHOW_HIDDEN_COOKIE_PREFIX = "explorer-show-hidden-";
const [choices, setChoices] = createSignal<Record<string, boolean>>({});
const [revealedCollection, setRevealedCollection] = createSignal<RevealedCollection>();

const [createdItemIDs, setCreatedItemIDs] = createSignal<string[]>([]);

const useExplorerView = () => {
  const { currentSession } = useWorkspace();
  // Per user, so the server renders it and other sign-ins keep theirs.
  const cookieName = () => `${SHOW_HIDDEN_COOKIE_PREFIX}${currentSession()?.user.id ?? ""}`;
  // Not a memo: server memos compute once, maybe before the session loads.
  const showHidden = () => choices()[cookieName()] ?? readCookie(cookieName()) === "1";
  const setShowHidden = (show: boolean) => {
    setChoices((current) => ({ ...current, [cookieName()]: show }));
    document.cookie = `${cookieName()}=${show ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax`;
  };

  return { showHidden, setShowHidden };
};

export {
  createdItemIDs,
  revealedCollection,
  setCreatedItemIDs,
  setRevealedCollection,
  useExplorerView
};
