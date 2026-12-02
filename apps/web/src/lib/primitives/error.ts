import { ORPCError } from "@orpc/client";

/** API errors' own messages; the fallback for network and internal errors. */
const getErrorMessage = (error: unknown, fallback: string): string => {
  const known = error instanceof ORPCError && error.code !== "INTERNAL_SERVER_ERROR";

  return known ? error.message : fallback;
};

export { getErrorMessage };
