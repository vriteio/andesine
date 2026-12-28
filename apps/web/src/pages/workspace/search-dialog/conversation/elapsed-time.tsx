import { type Component, createEffect, createMemo, createSignal, Index, onCleanup } from "solid-js";
import { SwapLabel } from "./step-item";

interface ElapsedTimeProps {
  startedAt: string;
  finishedAt: string | null;
}

const ElapsedTime: Component<ElapsedTimeProps> = (props) => {
  const [now, setNow] = createSignal(Date.now());
  // A memo, as each update of the answer would restart the interval.
  const finished = createMemo(() => Boolean(props.finishedAt));
  const time = () => {
    const end = props.finishedAt ? Date.parse(props.finishedAt) : now();
    // The server's and the browser's clocks can differ.
    const seconds = Math.max(0, Math.floor((end - Date.parse(props.startedAt)) / 1000));
    const minutes = Math.floor(seconds / 60);

    return `${minutes ? `${minutes}m\u00a0` : ""}${seconds % 60}s`;
  };

  createEffect(() => {
    if (finished()) return;

    const interval = setInterval(() => setNow(Date.now()), 1000);

    onCleanup(() => clearInterval(interval));
  });

  // Screen readers would say each second.
  return (
    <span
      class="flex shrink-0 flex-row-reverse font-mono text-sm font-normal text-base-300"
      aria-hidden="true"
    >
      {/* From the end, so the seconds keep their place. */}
      <Index each={[...time()].reverse()}>{(character) => <SwapLabel label={character()} />}</Index>
    </span>
  );
};

export { ElapsedTime };
