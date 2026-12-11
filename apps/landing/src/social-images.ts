import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import type { AstroIntegration } from "astro";
import { andesineIcons } from "@andesine/uno-preset";
import { socialImagePath } from "./social-image";

interface CardText {
  heading: string;
  highlight?: string;
}
interface CardNode {
  type: string;
  props: { style?: Record<string, number | string>; src?: string; children?: CardChildren };
}

type CardChildren = string | CardNode | Array<CardNode | false | undefined>;

const require = createRequire(import.meta.url);
const size = { width: 1200, height: 630 };
const entities: Record<string, string> = {
  "amp": "&",
  "lt": "<",
  "gt": ">",
  "quot": '"',
  "#39": "'"
};
// The app's logo icon, with the favicon's gradient.
const gradientLogo = andesineIcons.logo
  .replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"')
  .replace('fill="currentColor"', 'fill="url(#gradient)"')
  .replace(
    "><path",
    '><defs><linearGradient id="gradient" x1="0%" y1="100%" x2="100%" y2="0%"><stop stop-color="#f88f52" offset="0%"/><stop stop-color="#ff3617" offset="50%"/><stop stop-color="#f88f52" offset="100%"/></linearGradient></defs><path'
  );
// As the logo's and the hero's gradient text.
const gradientText = {
  color: "transparent",
  backgroundImage: "linear-gradient(to top right, #f88f52, #ff3617, #f88f52)",
  backgroundSize: "125% 100%",
  backgroundClip: "text"
};

const node = (type: string, props: CardNode["props"]): CardNode => ({ type, props });
const toText = (markup: string): string => {
  return markup
    .replace(/<!--[\s\S]*?-->|<[^>]+>/g, "")
    .replace(/&(\w+|#\d+);/g, (entity, name: string) => entities[name] ?? entity)
    .trim();
};
const fileDataUrl = async (file: string, type: string): Promise<string> => {
  return `data:${type};base64,${(await fs.readFile(file)).toString("base64")}`;
};
// The page's hero heading, with its highlighted part.
const readCardText = (html: string): CardText | undefined => {
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? "";
  const highlight = /<span[^>]*>([\s\S]*?)<\/span>/.exec(h1)?.[1];
  const heading = toText(h1.replace(/<span[\s\S]*<\/span>/, ""));

  if (!heading) return undefined;

  return { heading, highlight: highlight && toText(highlight) };
};
const renderCard = (text: CardText, assets: { logo: string; dots: string }): CardNode => {
  return node("div", {
    style: {
      ...size,
      position: "relative",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "72px 80px",
      backgroundColor: "#f9fafb",
      color: "#374151",
      fontFamily: "Nunito"
    },
    children: [
      node("img", {
        src: assets.dots,
        style: { position: "absolute", top: 0, left: 0, ...size }
      }),
      node("div", {
        style: { display: "flex", alignItems: "center", fontSize: 52, fontWeight: 700 },
        children: [
          // As the app's `Logo`: a 32px icon at 30px text.
          node("img", { src: assets.logo, style: { width: 55, height: 55 } }),
          node("span", { children: "ndesine" })
        ]
      }),
      node("div", {
        style: {
          display: "flex",
          flexDirection: "column",
          fontSize: 76,
          fontWeight: 700,
          lineHeight: 1.1
        },
        children: [
          node("span", { children: text.heading }),
          text.highlight
            ? node("span", { style: gradientText, children: text.highlight })
            : undefined
        ]
      })
    ]
  });
};

/** Renders a link preview image for each indexed page with a hero heading. */
const socialImages = (): AstroIntegration => ({
  name: "social-images",
  hooks: {
    "astro:build:done": async ({ dir, pages, logger }) => {
      const outDir = fileURLToPath(dir);
      const fontFile = (weight: number) => {
        return require.resolve(`@fontsource/nunito/files/nunito-latin-${weight}-normal.woff`);
      };
      const fonts = await Promise.all(
        ([600, 700] as const).map(async (weight) => {
          return { name: "Nunito", weight, data: await fs.readFile(fontFile(weight)) };
        })
      );
      const assets = {
        logo: `data:image/svg+xml;base64,${Buffer.from(gradientLogo).toString("base64")}`,
        dots: await fileDataUrl(
          fileURLToPath(new URL("assets/social-dots.svg", import.meta.url)),
          "image/svg+xml"
        )
      };

      await fs.mkdir(path.join(outDir, "_landing/social"), { recursive: true });
      await Promise.all(
        pages.map(async ({ pathname }) => {
          const pagePath = `/${pathname}`;
          // Pages such as `404.html` have no `index.html`, and no preview image.
          const html = await fs
            .readFile(path.join(outDir, pathname, "index.html"), "utf8")
            .catch(() => "");
          const text = readCardText(html);

          if (!html || html.includes('content="noindex"')) return;

          // The page's head already links the image, so a page without a heading fails the build.
          if (!text) throw new Error(`No hero heading for the social image of ${pagePath}`);

          const svg = await satori(renderCard(text, assets) as Parameters<typeof satori>[0], {
            ...size,
            fonts
          });
          const png = new Resvg(svg, { fitTo: { mode: "width", value: size.width } })
            .render()
            .asPng();

          await fs.writeFile(path.join(outDir, socialImagePath(pagePath)), png);
        })
      );
      logger.info(`Rendered social images in ${path.join(outDir, "_landing/social")}`);
    }
  }
});

export { socialImages };
