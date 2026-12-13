import {
  defineConfig,
  presetIcons,
  presetTypography,
  presetWind3,
  transformerCompileClass,
  transformerDirectives,
  transformerVariantGroup
} from "unocss";
import config from "./andesine.config";
import { logoSVG } from "./src/assets/andesine";

/** Light RGB of the base scale, after the Andesine app. */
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
const base = (level: number, alpha?: number): string => {
  return alpha === undefined ? `rgb(var(--base-${level}))` : `rgb(var(--base-${level}) / ${alpha})`;
};
const getBaseVariables = (rgb: Record<number, string>): string => {
  return baseLevels.map((level) => `--base-${level}:${rgb[level]};`).join("");
};
// The reset colors default borders (e.g. `<hr>`) with this variable.
const basePreflight = `:root{--un-default-border-color:${base(200)};${getBaseVariables(baseRGB)}}@media (prefers-color-scheme: dark){:root{${getBaseVariables(baseDarkRGB)}}}`;
// The typography preset's default shades, on the base scale.
const proseColors = Object.fromEntries(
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
  }).map(([key, level]) => [key, base(level)])
);
const brandGradient = `linear-gradient(to top right, ${config.brand.secondary}, ${config.brand.primary}, ${config.brand.secondary})`;
// Page content styles, after the Andesine editor.
const prose = {
  // Compact spacing, like the Andesine editor: blocks and headings are 0.5rem apart.
  "h1,h2,h3,h4,h5,h6": { "margin": "0.5rem 0", "font-weight": "600", "color": base(900) },
  "p,ul,ol,blockquote,pre,table,figure,img,video": { margin: "0.5rem 0" },
  "ul p,ol p": { margin: "0" },
  "a": {
    "font-weight": "500",
    "text-decoration-color": `${config.brand.tertiary}66`,
    "text-underline-offset": "2px",
    "transition": "text-decoration-color 200ms ease-out"
  },
  "a:hover": { "text-decoration-color": config.brand.tertiary },
  // A color change alone is hard to see, so keyboard focus also gets an outline.
  "a:focus-visible": {
    "text-decoration-color": config.brand.tertiary,
    "outline": `2px solid ${config.brand.tertiary}`,
    "outline-offset": "2px",
    "border-radius": "0.25rem"
  },
  ":not(pre)>code": {
    "position": "relative",
    "z-index": "0",
    "padding": "0.125rem 0.25rem",
    "font-weight": "500",
    "white-space": "pre-wrap",
    "color": "transparent",
    "background-image": brandGradient,
    "background-clip": "text"
  },
  ":not(pre)>code::before": {
    "content": '""',
    "position": "absolute",
    "inset": "0",
    "z-index": "-1",
    "border-radius": "0.375rem",
    "background-color": base(950, 0.04),
    "pointer-events": "none"
  },
  ":not(pre)>code::after": { content: "none" },
  "pre": {
    "border": `1px solid ${base(200)}`,
    "border-radius": "0.75rem",
    "background-color": `${base(0)} !important`
  },
  "blockquote": {
    "border-left": `3px solid ${base(300)}`,
    "padding-left": "1.375rem",
    "font-style": "normal",
    "color": base(500)
  },
  "blockquote p:first-of-type::before": { content: "none" },
  "blockquote p:last-of-type::after": { content: "none" },
  "table": {
    "display": "table",
    "width": "100%",
    "border-collapse": "separate",
    "border-spacing": "0",
    "overflow": "hidden",
    "border": `1px solid ${base(300)}`,
    "border-radius": "0.5rem"
  },
  "th,td": { "padding": "0.5rem", "vertical-align": "top", "text-align": "left" },
  "th>p:first-child,td>p:first-child": { "margin-top": "0" },
  "th>p:last-child,td>p:last-child": { "margin-bottom": "0" },
  "th": { "background-color": base(100, 0.8), "font-weight": "600", "color": base(700) },
  "tr+tr>td,tbody tr:first-child>td": { "border-top": `1px solid ${base(300)}` },
  "td+td,th+th": { "border-left": `1px solid ${base(300)}` },
  "img": { "border-radius": "0.5rem" },
  "hr": { "margin": "1.25rem 0", "border-color": base(200) }
};

export default defineConfig({
  content: {
    // Scan the sources too: Astro and Solid escape `&`, `>`, and `'` in compiled class strings.
    filesystem: ["src/**/*.{astro,tsx}"],
    // Class maps in the template's TypeScript modules too, e.g. the HTTP method colors; not
    // dependencies' JavaScript, which would add stray rules.
    pipeline: { include: [/\.(astro|[jt]sx|mdx?|html)($|\?)/, /[\\/]src[\\/].+\.ts($|\?)/] },
    // Extract icon names used in the config.
    inline: [JSON.stringify(config)]
  },
  layers: {
    icons: -4,
    b1: -3,
    b2: -2,
    components: -1,
    default: 1,
    utilities: 2
  },
  transformers: [
    transformerDirectives(),
    // Component defaults: `:base:` and `:base-2:` classes go to low layers, so `class` props win.
    transformerCompileClass({ classPrefix: "uno-b1-", layer: "b1", trigger: ":base:" }),
    {
      ...transformerCompileClass({ classPrefix: "uno-b2-", layer: "b2", trigger: ":base-2:" }),
      name: "@unocss/transformer-compile-class-2"
    },
    transformerVariantGroup()
  ],
  presets: [
    presetIcons({ collections: { andesine: { logo: logoSVG } } }),
    presetWind3({ dark: "media" }),
    presetTypography({ colorScheme: proseColors, cssExtend: prose })
  ],
  preflights: [{ getCSS: () => basePreflight }],
  theme: {
    colors: {
      base: Object.fromEntries(baseLevels.map((level) => [level, base(level)])),
      primary: config.brand.primary,
      secondary: config.brand.secondary,
      tertiary: config.brand.tertiary
    },
    animation: {
      keyframes: {
        "popover-in": "{from{opacity:0;transform:scale(0.95)}to{opacity:1;transform:scale(1)}}",
        "popover-out": "{from{opacity:1;transform:scale(1)}to{opacity:0;transform:scale(0.95)}}",
        "overlay-in":
          "{from{opacity:0;backdrop-filter:blur(0)}to{opacity:1;backdrop-filter:blur(4px)}}",
        "overlay-out":
          "{from{opacity:1;backdrop-filter:blur(4px)}to{opacity:0;backdrop-filter:blur(0)}}",
        "dialog-in":
          "{from{opacity:0;transform:translateY(2rem)}to{opacity:1;transform:translateY(0)}}",
        "dialog-out":
          "{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(2rem)}}"
      },
      durations: {
        "popover-in": "150ms",
        "popover-out": "150ms",
        "overlay-in": "300ms",
        "overlay-out": "300ms",
        "dialog-in": "300ms",
        "dialog-out": "300ms"
      },
      timingFns: {
        "popover-in": "ease-out",
        "popover-out": "ease-in",
        "overlay-in": "ease-out",
        "overlay-out": "ease-in",
        "dialog-in": "ease-out",
        "dialog-out": "ease-in"
      },
      counts: {
        "popover-in": "1 both",
        "popover-out": "1 both",
        "overlay-in": "1 both",
        "overlay-out": "1 both",
        "dialog-in": "1 both",
        "dialog-out": "1 both"
      }
    },
    fontFamily: {
      sans: `"Nunito Variable", ui-sans-serif, sans-serif`,
      mono: `"JetBrains Mono Variable", ui-monospace, monospace`
    }
  }
});
