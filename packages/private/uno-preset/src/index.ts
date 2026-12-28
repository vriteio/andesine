import { definePreset, type Rule } from "unocss";
import { colors } from "unocss/preset-wind3";

const andesineIcons = {
  logo: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.9069231,0 C13.0018372,0 13.9483357,0.635443279 14.397751,1.55766239 L18.5217192,9.80587694 C18.7187228,10.1865349 18.83,10.6187339 18.83,11.0769231 C18.83,12.606327 17.5901732,13.8461538 16.0607692,13.8461538 C14.9658551,13.8461538 14.0193566,13.2107106 13.5699414,12.2884915 L12.0384615,9.22476923 L6.15084166,22.3086788 C5.73044955,23.3025974 4.74628371,24 3.59923077,24 C2.06982685,24 0.83,22.7601732 0.83,21.2307692 C0.83,20.8083537 0.924579355,20.4080284 1.09371684,20.0498145 L9.35966608,1.68108512 C9.78247025,0.692617692 10.7638119,0 11.9069231,0 Z M18.3684615,14.7692308 C19.8978655,14.7692308 21.1376923,16.0090576 21.1376923,17.5384615 C21.1376923,19.0678655 19.8978655,20.3076923 18.3684615,20.3076923 C18.2141372,20.3076923 18.0627613,20.2950686 17.9153101,20.2707976 L12.83,19.8461538 L12.7298971,19.8440218 C11.5018339,19.7916084 10.5223077,18.7794252 10.5223077,17.5384615 C10.5223077,16.2639583 11.5554967,15.2307692 12.83,15.2307692 L17.9097768,14.8070421 C18.0589734,14.7821723 18.2122062,14.7692308 18.3684615,14.7692308 Z"></path></svg>`,
  ande: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3.66 19.13 10.86 3.13A2.13 2.13 0 0 1 14.7 3.05L17.87 9.39A2.13 2.13 0 0 1 14.07 11.29L12.9 8.95 7.54 20.87A2.13 2.13 0 0 1 3.66 19.13Z"/><path d="M14.14 15.35 18.22 14.99A2.13 2.13 0 1 1 18.22 19.22L14.14 18.86A1.77 1.77 0 0 1 14.14 15.35Z"/></svg>`
};
/** Light RGB of the base scale. */
const baseRGB: Record<number, string> = {
  0: "255 255 255",
  50: "249 250 251",
  100: "243 244 246",
  150: "236 238 241",
  200: "229 231 235",
  300: "209 213 219",
  400: "156 163 175",
  500: "107 114 128",
  600: "75 85 99",
  700: "55 65 81",
  800: "31 41 55",
  850: "27 37 52",
  900: "17 24 39",
  950: "14 20 34",
  1000: "0 0 0"
};
/** Neutral dark RGB of the base scale; surfaces (0-100) get lighter as they go up, like in light mode. */
const baseDarkRGB: Record<number, string> = {
  0: "26 26 26",
  50: "20 20 20",
  100: "14 14 14",
  150: "32 32 32",
  200: "38 38 38",
  300: "56 56 56",
  400: "120 120 120",
  500: "150 150 150",
  600: "175 175 175",
  700: "212 212 212",
  800: "229 229 229",
  850: "236 236 236",
  900: "242 242 242",
  950: "247 247 247",
  1000: "255 255 255"
};
const baseLevels = Object.keys(baseRGB).map(Number);
const andesineTheme = {
  colors: {
    primary: "#ff3617",
    secondary: "#f88f52",
    // Mix of primary and secondary
    tertiary: "#fc6335",
    gray: {
      ...colors,
      850: "#1b2534",
      950: "#0e1422"
    },
    base: Object.fromEntries(baseLevels.map((level) => [level, `rgb(var(--base-${level}))`]))
  }
};
const getBaseVariables = (rgb: Record<number, string>): string => {
  return baseLevels.map((level) => `--base-${level}:${rgb[level]};`).join("");
};
// The reset colors default borders (e.g. `<hr>`) with this variable.
const basePreflight = `:root{--un-default-border-color:rgb(var(--base-200));${getBaseVariables(baseRGB)}}:root.dark{${getBaseVariables(baseDarkRGB)}}`;
/** The typography preset's default shades, on the base scale; pass as `presetTypography`'s `colorScheme`. */
const proseColors = {
  ...Object.fromEntries(
    Object.entries({
      "body": 700,
      "headings": 900,
      "lead": 600,
      "links": 900,
      "bold": 900,
      "counters": 500,
      "bullets": 300,
      "hr": 200,
      "quotes": 900,
      "quote-borders": 200,
      "captions": 500,
      "kbd": 900,
      "kbd-shadows": 900,
      "code": 900,
      "th-borders": 300,
      "td-borders": 200
    }).map(([key, level]) => [key, `rgb(var(--base-${level}))`])
  ),
  // Code blocks stay dark in both modes; dark mode uses the neutral base-150.
  "pre-code": "light-dark(#e5e7eb, #e5e5e5)",
  "pre-bg": "light-dark(#1f2937, #202020)"
};
const andesineRules: Rule[] = [
  [
    /^mask-edge-fading-(?:\[side=(t|b|r|l)\]|(t|b|r|l))-(\d+)$/,
    ([, bracketSide, shortSide, value]) => {
      const side = bracketSide || shortSide;
      const rem = Number(value) / 4;
      const direction = {
        t: "to bottom",
        b: "to top",
        r: "to left",
        l: "to right"
      }[side];

      return {
        "mask-image": `linear-gradient(${direction}, transparent 0%, black ${rem}rem, black 100%)`,
        "mask-repeat": "no-repeat"
      };
    }
  ],
  [
    /^mask-edge-fading-(\d+)$/,
    ([, value]) => {
      const rem = Number(value) / 4;

      return {
        "mask-image": [
          `linear-gradient(to top, black 0%, black 100%)`,
          `linear-gradient(to top, transparent 0%, black 100%)`,
          `linear-gradient(to right, transparent 0%, black 100%)`,
          `linear-gradient(to bottom, transparent 0%, black 100%)`,
          `linear-gradient(to left, transparent 0%, black 100%)`
        ].join(", "),
        "mask-position": `center, top, right, bottom, left`,
        "mask-size": `100% 100%, 100% ${rem}rem, ${rem}rem 100%, 100% ${rem}rem, ${rem}rem 100%`,
        "mask-repeat": "no-repeat, no-repeat, no-repeat, no-repeat, no-repeat",
        "mask-composite": "subtract, add, add, add"
      };
    }
  ]
];
/** Andesine theme tokens and rules, shared by the web app, landing, and extension builds. */
const presetAndesine = definePreset(() => ({
  name: "andesine",
  theme: andesineTheme,
  rules: andesineRules,
  preflights: [{ getCSS: () => basePreflight }]
}));

export { andesineIcons, andesineTheme, presetAndesine, proseColors };
