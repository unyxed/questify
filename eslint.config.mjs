// ESLint flat config. Encodes AGENTS.md conventions; layer imports are enforced by dependency-cruiser.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const nodeScriptGlobals = {
  process: "readonly",
  console: "readonly", // CLI scripts only; app code is covered by no-console below
  URL: "readonly",
  module: "readonly", // CommonJS config files
};

export default tseslint.config(
  // A leftover `eslint-disable` (for example on an `any` that was later typed) is an error.
  { linterOptions: { reportUnusedDisableDirectives: "error" } },
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/target/**",
      "src-tauri/**",
      "contracts/fixtures/**",
      "packages/cli/fixtures/**",
      "coverage/**",
      "examples/**",
      "tools/**",
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // AGENTS.md: "no `any` without a comment". Allow it only with a justified disable comment.
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-expect-error": "allow-with-description" },
      ],
      // AGENTS.md: no console.log in app code; use the logger (file + debug panel).
      "no-console": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },

  // packages/core is pure: no DOM, no I/O, no clock, no randomness (inject Clock and Rng).
  {
    files: ["packages/core/src/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...[
          "window",
          "document",
          "navigator",
          "localStorage",
          "sessionStorage",
          "fetch",
          "process",
          "require",
          "crypto",
          "setTimeout",
          "setInterval",
          "queueMicrotask",
          "globalThis",
          "performance",
        ].map((name) => ({ name, message: "packages/core is pure: no DOM, I/O or Node globals." })),
      ],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: "Inject a Clock instead." },
        { object: "Math", property: "random", message: "Inject an Rng instead." },
        { object: "performance", property: "now", message: "Inject a Clock instead." },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "Inject a Clock instead of reading the current time.",
        },
        {
          selector: "CallExpression[callee.name='Date']",
          message: "Date() returns the current time; inject a Clock instead.",
        },
      ],
    },
  },

  // UI code
  {
    files: ["apps/desktop/**/*.{ts,tsx}"],
    ...reactHooks.configs.flat["recommended-latest"],
  },

  // Plain JS/MJS/CJS files and config files are not part of any tsconfig project.
  {
    files: ["**/*.{js,mjs,cjs}"],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ["scripts/**/*.mjs", "*.config.mjs", ".dependency-cruiser.cjs"],
    languageOptions: { globals: nodeScriptGlobals },
    rules: { "no-console": "off" },
  },

  // The CLI is a terminal program: stdout is its interface.
  {
    files: ["packages/cli/src/**/*.ts"],
    rules: { "no-console": "off" },
  },

  prettier,
);
