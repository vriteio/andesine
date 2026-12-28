import clsx from "clsx";
import { type Component, createUniqueId } from "solid-js";

interface AndeLoaderProps {
  class?: string;
}

const AndeLoader: Component<AndeLoaderProps> = (props) => {
  const gradientID = createUniqueId();

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={`url(#${gradientID})`}
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={clsx("shrink-0", props.class)}
      aria-hidden="true"
    >
      {/* In the icon's units, so both paths share one gradient. */}
      <linearGradient id={gradientID} gradientUnits="userSpaceOnUse" x1="2" y1="22" x2="22" y2="2">
        <stop class="text-primary" stop-color="currentColor" />
        <stop class="text-secondary" offset="1" stop-color="currentColor" />
      </linearGradient>
      <path
        class="outline-trace"
        pathLength="100"
        d="M3.66 19.13 10.86 3.13A2.13 2.13 0 0 1 14.7 3.05L17.87 9.39A2.13 2.13 0 0 1 14.07 11.29L12.9 8.95 7.54 20.87A2.13 2.13 0 0 1 3.66 19.13Z"
      />
      <path
        class="outline-trace"
        pathLength="100"
        d="M14.14 15.35 18.22 14.99A2.13 2.13 0 1 1 18.22 19.22L14.14 18.86A1.77 1.77 0 0 1 14.14 15.35Z"
      />
    </svg>
  );
};

export { AndeLoader };
