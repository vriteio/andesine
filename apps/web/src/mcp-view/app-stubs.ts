import { type client as apiClient } from "#web/lib/api/client";

/** The build uses this module for the API and workspace links, as the view has neither. */
const client = {} as typeof apiClient;
const useLinkEntries = () => () => [];

export { client, useLinkEntries };
export { config } from "#web/lib/api/config";
