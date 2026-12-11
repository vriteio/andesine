import { execFileSync } from "node:child_process";
import fs from "node:fs";
import type { APIRoute } from "astro";

const pages = Object.keys(import.meta.glob("./**/*.astro"))
  // The editor demo opens local drafts only, and the 404 page isn't a page to index.
  .filter((file) => !file.includes("[") && !["./try.astro", "./404.astro"].includes(file))
  .map((file) => ({
    file: `src/pages/${file.slice(2)}`,
    path: file
      .replace(/^\.\//, "/")
      .replace(/(index)?\.astro$/, "")
      .replace(/([^/])$/, "$1/")
  }));

// The Markdown copy changes with the page's copy, unlike the page file; legal pages have none.
const lastModified = (page: { file: string; path: string }): string => {
  const markdown = `public${page.path}index.md`;
  const file = fs.existsSync(markdown) ? markdown : page.file;

  try {
    return execFileSync("git", ["log", "-1", "--format=%cs", "--", file], {
      encoding: "utf8"
    }).trim();
  } catch {
    return "";
  }
};

const GET: APIRoute = ({ site }) => {
  const urls = pages
    .map((page) => {
      const date = lastModified(page);

      return `<url><loc>${new URL(page.path, site)}</loc>${date && `<lastmod>${date}</lastmod>`}</url>`;
    })
    .join("");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
    { headers: { "Content-Type": "application/xml" } }
  );
};

export { GET };
