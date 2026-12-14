import type { EditorPeople, EditorPerson } from "@andesine/editor";
import { createAsync } from "@solidjs/router";
import { type Accessor, createMemo } from "solid-js";
import { membershipsQuery } from "#web/lib/data/people";

/** All members' names; `list` limits who can be picked, else active members. */
const createEditorPeople = (list?: Accessor<EditorPerson[]>): EditorPeople => {
  const members = createAsync(async () => membershipsQuery().catch(() => []), {
    initialValue: []
  });
  const people = createMemo(() => {
    return new Map(
      members.latest.map(({ id, kind, profile }) => {
        const name = profile.name || profile.email || "Member";

        return [
          id,
          { id, name, image: profile.image, email: profile.email, guest: kind === "guest" }
        ];
      })
    );
  });

  const active = () => {
    return members.latest
      .filter(({ deactivatedAt }) => !deactivatedAt)
      .map(({ id }) => people().get(id)!);
  };

  return { list: list ?? active, get: (id) => people().get(id) };
};

export { createEditorPeople };
