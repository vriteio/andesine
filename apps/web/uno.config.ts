import {
  presetTypography,
  presetWind3,
  presetIcons,
  transformerDirectives,
  transformerVariantGroup
} from "unocss";
import { defineConfig } from "unocss/vite";
import { andesineIcons, presetAndesine, proseColors } from "@andesine/uno-preset";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformerCompileClass } from "unocss";

const ICON_MASK = "var(--un-icon) no-repeat";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(projectRoot, "../..");
const config = defineConfig({
  content: {
    // Other plain .ts files stay out; add the ones with icon names here.
    pipeline: {
      include: [
        /\.(vue|svelte|[jt]sx|mdx?|astro|html)($|\?)/,
        /\/(search-dialog\/(?:commands\/[^/]+|conversation\/use-item-links)|lib\/data\/theme|webhook\/configuration|block-menu\/extension-actions|comments\/panel)\.ts($|\?)/
      ]
    },
    filesystem: [
      `${projectRoot}/src/**/*.{ts,tsx,html}`,
      `${workspaceRoot}/packages/private/components/src/**/*.{ts,tsx,html}`,
      `${workspaceRoot}/packages/private/editor/src/**/*.{ts,tsx,html}`
    ]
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
    transformerCompileClass({
      classPrefix: "uno-b1-",
      layer: "b1",
      trigger: ":base:"
    }),
    {
      ...transformerCompileClass({
        classPrefix: "uno-b2-",
        layer: "b2",
        trigger: ":base-2:"
      }),
      name: "@unocss/transformer-compile-class-2"
    },
    transformerVariantGroup()
  ],
  shortcuts: [
    // Default layer, so it overrides `:base:` sizes
    ["text-row", "md:text-[15px]", { layer: "default" }],
    // Not `hover-…`, which UnoCSS reads as a variant
    [
      "row-shade",
      "media-mouse:hover:bg-gradient-to-r media-mouse:hover:from-base-500/10 media-mouse:hover:to-transparent"
    ]
  ],
  presets: [
    presetIcons({ collections: { andesine: andesineIcons } }),
    presetWind3({ dark: "class" }),
    presetTypography({ colorScheme: proseColors }),
    presetAndesine()
  ],
  postprocess: [
    // Chrome serializes `var()` in mask shorthands as empty longhands, which hides icons in replays.
    (util) => {
      util.entries = util.entries.flatMap(([property, value]) => {
        const iconMask =
          (property === "mask" || property === "-webkit-mask") && value === ICON_MASK;

        if (!iconMask) return [[property, value]];

        return [
          [`${property}-image`, "var(--un-icon)"],
          [`${property}-repeat`, "no-repeat"]
        ];
      });
    }
  ]
});

export default config;
