import {
  type assistantMessages,
  type comments,
  type CommentProposalData,
  type DatabaseClient
} from "@andesine/server/database";
import { ORPCError } from "@orpc/server";
import { and, eq, sql } from "drizzle-orm";
import { type CommentTarget, isVisibleTo } from "#backend/lib/comments";
import { type AuthorizedCollectionTree, getViewerID, type SessionData } from "#backend/lib/policy";

const assertCanDecide = (
  auth: SessionData,
  authorization: AuthorizedCollectionTree,
  comment: CommentTarget
): void => {
  const isPrivate = comment.visibleToID !== null;

  if (isPrivate && !isVisibleTo(auth, comment)) {
    throw new ORPCError("NOT_FOUND", { message: "Comment not found" });
  }

  const canDecide = isPrivate || authorization.canEntry(comment.collectionID, "comment:resolve");

  if (!getViewerID(auth) || !canDecide) {
    throw new ORPCError("FORBIDDEN", { message: "Missing permission to decide on the proposal" });
  }
};
/** Claims an open proposal, so it can't be applied twice. */
const claimProposal = async (
  database: DatabaseClient,
  target: typeof comments | typeof assistantMessages,
  id: string,
  state: "applying" | "dismissed"
): Promise<CommentProposalData> => {
  const table = target as typeof comments;
  // A restart during an apply leaves it applying.
  const [claimed] = await database
    .update(table)
    .set({
      proposal: sql`jsonb_set(${table.proposal}, '{state}', to_jsonb(${state}::text))`
    })
    .where(and(eq(table.id, id), sql`${table.proposal}->>'state' = 'open'`))
    .returning({ proposal: table.proposal });

  if (!claimed?.proposal) {
    throw new ORPCError("CONFLICT", { message: "The proposal isn't open" });
  }

  return claimed.proposal;
};

export { assertCanDecide, claimProposal };
