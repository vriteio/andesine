import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import solid from "vite-plugin-solid";
import unoCSS from "unocss/vite";
import unoConfig from "./uno.config";

// AI apps show the view in a narrow column, where the desktop layout still fits.
const DESKTOP_WIDTH = "480px";

const appStubs = fileURLToPath(new URL("src/mcp-view/app-stubs.ts", import.meta.url));

export default defineConfig({
  base: "./",
  build: {
    outDir: "public/mcp-view",
    emptyOutDir: true,
    copyPublicDir: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/mcp-view/index.tsx",
      output: {
        entryFileNames: "view.js",
        chunkFileNames: "[name]-[hash].js",
        assetFileNames: ({ names }) => {
          return names.some((name) => name.endsWith(".css"))
            ? "view.css"
            : "[name]-[hash][extname]";
        }
      }
    }
  },
  experimental: {
    // Shared files, e.g. fonts, stay at the app's root.
    renderBuiltUrl: (filename, { type }) =>
      type === "public" ? `/${filename}` : { relative: true }
  },
  plugins: [
    {
      name: "desktop-width",
      enforce: "pre",
      transform: (code) => {
        return code.replaceAll("(min-width: 768px)", `(min-width: ${DESKTOP_WIDTH})`);
      }
    },
    unoCSS({
      ...unoConfig,
      configFile: false,
      theme: { breakpoints: { md: DESKTOP_WIDTH } }
    }),
    solid()
  ],
  resolve: {
    tsconfigPaths: true,
    alias: [{ find: /^#web\/(lib\/api|pages\/workspace\/editor\/links)$/, replacement: appStubs }]
  }
});
