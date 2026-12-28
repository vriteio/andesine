import type { EditorPeople, EditorPerson } from "@andesine/editor";
import { createAsync } from "@solidjs/router";
import { type Accessor, createMemo } from "solid-js";
import { useWorkspace } from "#web/context/workspace";
import { ASSISTANT_PROFILE, membershipsQuery } from "#web/lib/data/people";

const createEditorPeople = (list?: Accessor<EditorPerson[]>): EditorPeople => {
  const { currentWorkspace } = useWorkspace();
  const members = createAsync(async () => membershipsQuery().catch(() => []), {
    initialValue: []
  });
  const assistant = (): EditorPerson[] => {
    const id = currentWorkspace()?.assistant.memberID;

    return id ? [{ id, ...ASSISTANT_PROFILE, assistant: true }] : [];
  };
  const people = createMemo(() => {
    return new Map<string, EditorPerson>([
      ...assistant().map((person) => [person.id, person] as const),
      ...members.latest.map(({ id, kind, profile }) => {
        const name = profile.name || profile.email || "Member";

        return [
          id,
          { id, name, image: profile.image, email: profile.email, guest: kind === "guest" }
        ] as const;
      })
    ]);
  });

  const active = () => {
    return members.latest
      .filter(({ deactivatedAt }) => !deactivatedAt)
      .map(({ id }) => people().get(id)!);
  };

  const mentionable = () => {
    const workspace = currentWorkspace();
    const canAsk =
      workspace?.assistant.configured && workspace.assistant.enabled && !workspace.guest;

    return [...(canAsk ? assistant() : []), ...(list?.() ?? [])];
  };

  return { list: list ? mentionable : active, get: (id) => people().get(id) };
};

export { createEditorPeople };
