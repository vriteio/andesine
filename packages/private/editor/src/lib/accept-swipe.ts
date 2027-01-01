interface AcceptSwipeOptions {
  /** The suggested text, which fills with the text color as the finger moves. */
  getText(): HTMLElement | null | undefined;
  accept(): void;
}
interface SwipeStart {
  x: number;
  y: number;
  time: number;
}

const ACCEPT_DISTANCE = 96;
const START_DISTANCE = 8;
// Slower touches are long presses, which select text or move the cursor.
const MAX_START_DELAY = 300;
const FILL_STYLES = ["background-image", "background-clip", "-webkit-text-fill-color"];

const fillText = (text: HTMLElement, progress: number): void => {
  const end = `${progress * 100}%`;
  const values = [
    `linear-gradient(to right, rgb(var(--base-700)) ${end}, currentColor ${end})`,
    "text",
    "transparent"
  ];

  FILL_STYLES.forEach((name, index) => text.style.setProperty(name, values[index]));
};
/** Accepts a suggestion with a swipe to the right on its lines, as touch has no Tab key. */
const trackAcceptSwipe = (element: HTMLElement, options: AcceptSwipeOptions): (() => void) => {
  let start: SwipeStart | undefined;
  let progress = 0;

  const reset = () => {
    const text = options.getText();

    start = undefined;
    progress = 0;
    FILL_STYLES.forEach((name) => text?.style.removeProperty(name));
  };
  const handleStart = ({ touches, timeStamp }: TouchEvent) => {
    const rect = options.getText()?.getBoundingClientRect();
    const { clientX, clientY } = touches[0];
    const isOnText = rect && clientY >= rect.top && clientY <= rect.bottom;

    reset();

    if (isOnText && touches.length === 1) start = { x: clientX, y: clientY, time: timeStamp };
  };
  const handleMove = (event: TouchEvent) => {
    const text = options.getText();

    if (!start || !text) return;

    const x = event.touches[0].clientX - start.x;
    const y = Math.abs(event.touches[0].clientY - start.y);

    if (!progress) {
      const isSlow = event.timeStamp - start.time > MAX_START_DELAY;

      if (Math.max(Math.abs(x), y) < START_DISTANCE) return;

      if (x <= y || isSlow) {
        start = undefined;

        return;
      }
    }

    // Keeps the page from scrolling, and the cursor in its place.
    event.preventDefault();
    // Above 0, so a swipe back can go on again.
    progress = Math.min(1, Math.max(0.01, x / ACCEPT_DISTANCE));
    fillText(text, progress);
  };
  const handleEnd = () => {
    const isAccepted = progress === 1 && Boolean(options.getText());

    reset();
    if (isAccepted) options.accept();
  };

  element.addEventListener("touchstart", handleStart, { passive: true });
  element.addEventListener("touchmove", handleMove, { passive: false });
  element.addEventListener("touchend", handleEnd);
  element.addEventListener("touchcancel", reset);

  return () => {
    element.removeEventListener("touchstart", handleStart);
    element.removeEventListener("touchmove", handleMove);
    element.removeEventListener("touchend", handleEnd);
    element.removeEventListener("touchcancel", reset);
  };
};

export { trackAcceptSwipe };
