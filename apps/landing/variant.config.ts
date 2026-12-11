// `LANDING_VARIANT=classic` builds the previous landing page from `src-classic`; the default is the app-shell one in `src`.
const classic = process.env.LANDING_VARIANT === "classic";
const srcDir = classic ? "src-classic" : "src";

export { classic, srcDir };
