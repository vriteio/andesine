import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import solid from "@astrojs/solid-js";
import unoCSS from "@unocss/astro";
import { classic, srcDir } from "./variant.config";
import { socialImages } from "./src/social-images";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const httpsKeyPath = process.env.HTTPS_KEY_PATH;
const httpsCertPath = process.env.HTTPS_CERT_PATH;
const docsDevURL = process.env.DOCS_DEV_URL;
const hasIncompleteHTTPSConfig = Boolean(httpsKeyPath) !== Boolean(httpsCertPath);

if (hasIncompleteHTTPSConfig) {
  throw new Error("HTTPS_KEY_PATH and HTTPS_CERT_PATH must be set together");
}

export default defineConfig({
  site: "https://andesine.app",
  srcDir: `./${srcDir}`,
  output: "static",
  build: { assets: "_landing" },
  devToolbar: { enabled: false },
  server: { host: true, port: 43213, allowedHosts: [".local"] },
  // The reset goes before UnoCSS, so utilities win over it, e.g. on `type="button"` buttons; the classic page imports its own.
  integrations: [unoCSS({ injectReset: !classic }), solid(), ...(classic ? [] : [socialImages()])],
  vite: {
    ssr: { noExternal: ["@andesine/components", "@andesine/web"] },
    // Bundled for prerendering, as their exports use directory imports.
    environments: { prerender: { resolve: { noExternal: [/^@atlaskit\//] } } },
    resolve: { tsconfigPaths: true },
    server: {
      // In production, the docs are served at `/docs` by the same host.
      ...(docsDevURL && { proxy: { "/docs": { target: docsDevURL, changeOrigin: true } } }),
      ...(httpsKeyPath &&
        httpsCertPath && {
          https: {
            key: fs.readFileSync(path.resolve(repositoryRoot, httpsKeyPath)),
            cert: fs.readFileSync(path.resolve(repositoryRoot, httpsCertPath))
          }
        })
    }
  }
});
