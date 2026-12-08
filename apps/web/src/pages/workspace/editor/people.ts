import type { EditorPeople, EditorPerson } from "@andesine/editor";
import { createAsync } from "@solidjs/router";
import { type Accessor, createMemo } from "solid-js";
import { membershipsQuery } from "#web/lib/data/people";

/** Names of all members; `list` are the people to pick, e.g. readers of the entry, or all. */
const createEditorPeople = (list?: Accessor<EditorPerson[]>): EditorPeople => {
  // With an initial value, so the editor doesn't suspend while they load.
  const members = createAsync(async () => membershipsQuery().catch(() => []), {
    initialValue: []
  });
  const people = createMemo(() => {
    return new Map(
      members.latest.map(({ id, profile }) => {
        return [id, { id, name: profile.name || profile.email || "Member", image: profile.image }];
      })
    );
  });

  return { list: list ?? (() => [...people().values()]), get: (id) => people().get(id) };
};

export { createEditorPeople };
