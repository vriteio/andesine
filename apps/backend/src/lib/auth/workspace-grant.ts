import { publicID } from "@andesine/contracts/primitives";

/** The workspaces picked at consent: their short IDs, or all of the person's, later ones too. */
type WorkspaceGrant = string[] | "all";

const MAX_GRANTED_WORKSPACES = 50;

const parseWorkspaceGrant = (value: unknown): WorkspaceGrant | null => {
  if (value === "all") return value;

  const workspaceIDs = typeof value === "string" ? [...new Set(value.split(","))] : [];
  const isValid =
    workspaceIDs.length > 0 &&
    workspaceIDs.length <= MAX_GRANTED_WORKSPACES &&
    workspaceIDs.every((workspaceID) => publicID("ws").safeParse(workspaceID).success);

  return isValid ? workspaceIDs : null;
};
const isWorkspaceGranted = (grant: WorkspaceGrant, workspaceID: string): boolean => {
  return grant === "all" || grant.includes(workspaceID);
};
const isMultiWorkspaceGrant = (grant: WorkspaceGrant): boolean => {
  return grant === "all" || grant.length > 1;
};

export { isMultiWorkspaceGrant, isWorkspaceGranted, parseWorkspaceGrant };
export type { WorkspaceGrant };
