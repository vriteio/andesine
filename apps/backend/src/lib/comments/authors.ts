import { visitors, type DatabaseClient } from "@andesine/server/database";
import { type Visitor } from "@andesine/contracts/entities";
import { toVisitorID, toUUID } from "@andesine/contracts/primitives";
import { inArray } from "drizzle-orm";
import { getActorMemberID, getViewerID, type SessionData } from "#backend/lib/policy";

interface CommentAuthor {
  authorID: string | null;
  visitorID: string | null;
}

/** The member or the visitor that writes, as UUIDs. */
const getCommentAuthor = (auth: SessionData): CommentAuthor => {
  const memberID = getActorMemberID(auth);

  return {
    authorID: memberID ? toUUID(memberID) : null,
    visitorID: auth.visitor ? toUUID(auth.visitor.visitorID) : null
  };
};
const getInvokerID = (auth: SessionData): string | null => {
  return auth.assistant && auth.session ? toUUID(auth.session.memberID) : null;
};
const isCommentAuthor = (auth: SessionData, written: CommentAuthor): boolean => {
  const { authorID, visitorID } = getCommentAuthor(auth);

  return (
    (Boolean(authorID) && authorID === written.authorID) ||
    (Boolean(visitorID) && visitorID === written.visitorID)
  );
};
const isVisibleTo = (auth: SessionData, { visibleToID }: { visibleToID: string | null }) => {
  const viewerID = getViewerID(auth);

  return Boolean(viewerID) && visibleToID === toUUID(viewerID!);
};
const loadVisitors = async (
  database: DatabaseClient,
  rows: Array<{ visitorID: string | null }>
): Promise<Map<string, Visitor>> => {
  const ids = [...new Set(rows.flatMap(({ visitorID }) => (visitorID ? [visitorID] : [])))];

  if (!ids.length) return new Map();

  const found = await database
    .select({ id: visitors.id, name: visitors.name })
    .from(visitors)
    .where(inArray(visitors.id, ids));

  return new Map(found.map(({ id, name }) => [id, { id: toVisitorID(id), name }]));
};

export { getCommentAuthor, getInvokerID, isCommentAuthor, isVisibleTo, loadVisitors };
export type { CommentAuthor };
