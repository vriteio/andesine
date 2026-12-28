import { getRequestEvent } from "solid-js/web";

const readCookieValue = (cookieHeader: string, name: string) => {
  const prefix = `${name}=`;

  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
};
/** A cookie from the request on the server, or from the document in the browser. */
const readCookie = (name: string) => {
  const event = getRequestEvent();
  const cookieHeader = event
    ? event.request.headers.get("cookie") || ""
    : typeof document === "undefined"
      ? ""
      : document.cookie;

  return readCookieValue(cookieHeader, name);
};

export { readCookie };
