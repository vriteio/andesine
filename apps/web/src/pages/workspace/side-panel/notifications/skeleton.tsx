import { Skeleton } from "@andesine/components";
import clsx from "clsx";
import { type Component, For, Show } from "solid-js";

interface SkeletonRow {
  title: string;
  quote?: string;
}
interface SkeletonGroup {
  label: string;
  rows: SkeletonRow[];
}

const SKELETON_GROUPS: SkeletonGroup[] = [
  { label: "w-24", rows: [{ title: "w-36", quote: "w-40" }, { title: "w-28" }] },
  { label: "w-20", rows: [{ title: "w-32", quote: "w-36" }] }
];

const NotificationsSkeleton: Component = () => {
  return (
    <div class="flex flex-col gap-3">
      <For each={SKELETON_GROUPS}>
        {(group) => (
          <div class="flex flex-col gap-px">
            <div class="flex h-4.5 items-center pl-1.5">
              <Skeleton class={clsx("h-3 rounded-[0.25rem]", group.label)} />
            </div>
            <For each={group.rows}>
              {(row) => (
                <div class="flex items-start gap-1 py-1 pl-0.75">
                  <div class="flex h-6 w-6 shrink-0 items-center justify-center">
                    <Skeleton class="h-5 w-5 rounded-md" />
                  </div>
                  <div class="flex flex-1 flex-col gap-1">
                    <div class="flex h-6 items-center">
                      <Skeleton class={clsx("h-4 rounded-md", row.title)} />
                    </div>
                    <div class="-mt-1.5 flex h-4 items-center">
                      <Skeleton class="h-3 w-16 rounded-[0.25rem]" />
                    </div>
                    <Show when={row.quote}>
                      {(quote) => (
                        <div class="mt-0.5 flex h-4.5 items-center">
                          <Skeleton class={clsx("h-3 rounded-[0.25rem]", quote())} />
                        </div>
                      )}
                    </Show>
                  </div>
                </div>
              )}
            </For>
          </div>
        )}
      </For>
    </div>
  );
};

export { NotificationsSkeleton };
