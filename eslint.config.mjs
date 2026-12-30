import eslint from "@eslint/js";
import prettier from "eslint-config-prettier/flat";
import globals from "globals";
import tseslint from "typescript-eslint";
import { existsSync, readFileSync } from "node:fs";

const codeFiles = ["**/*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}"];
const javascriptFiles = ["**/*.{cjs,js,jsx,mjs}"];
const typescriptFiles = ["**/*.{cts,mts,ts,tsx}"];
const packageExportsPattern = {
  // A leading `#` starts a comment in `group` patterns.
  regex: "^(#editor/|@andesine/(components|editor)/src/)",
  message: "Import through the package's public exports."
};
// The app modules `apps/web/src/landing.ts` exports, as source files.
const landingFiles = [
  ...readFileSync(`${import.meta.dirname}/apps/web/src/landing.ts`, "utf8").matchAll(
    /from "\.\/(.+)"/g
  )
].map(([, path]) => {
  const candidates = [".ts", ".tsx", "/index.ts", "/index.tsx"].map((ending) => {
    return `apps/web/src/${path}${ending}`;
  });
  const file = candidates.find((candidate) => existsSync(`${import.meta.dirname}/${candidate}`));

  if (!file) throw new Error(`No source file for "./${path}" in apps/web/src/landing.ts`);

  return file;
});

export default tseslint.config(
  {
    ignores: [
      "**/.astro/**",
      "**/.next/**",
      "**/.turbo/**",
      "**/.wrangler/**",
      "**/coverage/**",
      "**/dist/**",
      "apps/web/public/mcp-view/**",
      "**/node_modules/**"
    ]
  },
  {
    ...eslint.configs.recommended,
    files: javascriptFiles,
    languageOptions: {
      globals: globals.node
    }
  },
  ...tseslint.configs.recommended,
  {
    files: codeFiles,
    rules: {
      "no-void": ["error", { allowAsStatement: true }],
      "max-lines": [
        "warn",
        {
          max: 400,
          skipBlankLines: true,
          skipComments: true
        }
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@andesine/components/src/**", "@andesine/editor/src/**"],
              message: "Import through the package's public exports."
            }
          ]
        }
      ]
    }
  },
  {
    files: typescriptFiles,
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: [
            "*.config.ts",
            "apps/*/*.config.ts",
            "packages/public/*/rolldown.config.ts"
          ]
        },
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      "@typescript-eslint/no-floating-promises": ["error", { ignoreVoid: true }],
      "@typescript-eslint/no-meaningless-void-operator": ["error"],
      "@typescript-eslint/ban-ts-comment": "warn",
      "@typescript-eslint/consistent-type-imports": [
        "error",
        {
          fixStyle: "inline-type-imports",
          prefer: "type-imports"
        }
      ],
      "@typescript-eslint/no-empty-object-type": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          varsIgnorePattern: "^_"
        }
      ]
    }
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [packageExportsPattern]
        }
      ]
    }
  },
  {
    // shortcut: relative imports aren't checked, so a module they import must be in `landing.ts` too.
    files: landingFiles,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            packageExportsPattern,
            {
              regex: "^(#web/|@solidjs/router$|@tanstack/solid-query$)",
              message:
                "The landing page imports this module; keep it free of app contexts and APIs."
            }
          ]
        }
      ]
    }
  },
  prettier
);
