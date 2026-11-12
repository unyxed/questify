/**
 * Import contracts (ADR 0002, 0011, 0013; docs/architecture.md). Run with `pnpm deps`.
 * Each rule has a failing fixture in contracts/fixtures; see contracts/contracts.test.ts.
 */
const CORE_ALLOWED_NPM = "node_modules/(zod|smol-toml|fast-xml-parser|fast-xml-validator)(/|$)";
const TEST_FILE = "\\.test\\.tsx?$";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular imports hide layering mistakes.",
      from: {},
      to: { circular: true },
    },

    // --- packages/core is pure -------------------------------------------------
    {
      name: "core-not-to-apps",
      severity: "error",
      comment: "core imports nothing from the desktop app or the CLI.",
      from: { path: "^packages/core/" },
      to: { path: "^(apps/|packages/cli/)" },
    },
    {
      name: "core-no-node-builtins",
      severity: "error",
      comment: "core has no I/O: no node:fs, node:child_process, ...",
      from: { path: "^packages/core/src/", pathNot: TEST_FILE },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "core-allowed-npm-only",
      severity: "error",
      comment:
        "core may import only zod, a TOML parser and an XML parser with its validator (docs/conventions.md).",
      from: { path: "^packages/core/src/", pathNot: TEST_FILE },
      to: {
        dependencyTypes: [
          "npm",
          "npm-dev",
          "npm-optional",
          "npm-peer",
          "npm-no-pkg",
          "npm-unknown",
        ],
        pathNot: CORE_ALLOWED_NPM,
      },
    },

    // --- one-way layers inside core --------------------------------------------
    {
      name: "core-domain-imports-nothing",
      severity: "error",
      comment: "domain is the innermost layer.",
      from: { path: "^packages/core/src/domain/" },
      to: { path: "^packages/core/src/(formats|ports|app)/" },
    },
    {
      name: "core-ports-only-domain",
      severity: "error",
      comment: "ports are interfaces; they may mention domain types only.",
      from: { path: "^packages/core/src/ports/" },
      to: { path: "^packages/core/src/(formats|app)/" },
    },
    {
      name: "core-formats-only-domain",
      severity: "error",
      comment: "formats (schemas, parsers) may use domain types only.",
      from: { path: "^packages/core/src/formats/" },
      to: { path: "^packages/core/src/(ports|app)/" },
    },

    // --- consumers use core through its public entry point ----------------------
    {
      name: "consumers-use-core-public-api",
      severity: "error",
      comment: "apps and the CLI import @questify/core, never its internal files.",
      from: { path: "^(apps|packages/cli)/" },
      to: { path: "^packages/core/src/", pathNot: "^packages/core/src/index\\.ts$" },
    },
    {
      name: "desktop-not-to-cli",
      severity: "error",
      comment: "The UI talks to core services only; the CLI is a separate adapter.",
      from: { path: "^apps/" },
      to: { path: "^packages/cli/" },
    },
    {
      name: "cli-not-to-apps",
      severity: "error",
      comment: "The CLI depends on core only.",
      from: { path: "^packages/cli/" },
      to: { path: "^apps/" },
    },

    // --- desktop: Tauri access is confined, composition only in bootstrap --------
    {
      name: "tauri-only-in-adapters",
      severity: "error",
      comment: "Only adapters and bootstrap.ts may import @tauri-apps/*.",
      from: {
        path: "^apps/desktop/src/",
        pathNot: "^apps/desktop/src/(adapters/|bootstrap\\.ts$)",
      },
      to: { path: "node_modules/@tauri-apps/" },
    },
    {
      name: "adapters-only-from-bootstrap",
      severity: "error",
      comment: "Screens, views, canvases etc. never import adapters; bootstrap.ts wires them.",
      from: {
        path: "^apps/desktop/src/",
        pathNot: "^apps/desktop/src/(bootstrap\\.ts$|adapters/)",
      },
      to: { path: "^apps/desktop/src/adapters/" },
    },

    // --- hygiene ----------------------------------------------------------------
    {
      name: "src-not-to-dev-dependencies",
      severity: "error",
      comment: "Shipped source must not import dev-only packages.",
      from: { path: "^(apps|packages)/[^/]+/src/", pathNot: TEST_FILE },
      to: { dependencyTypes: ["npm-dev"] },
    },
    {
      name: "not-to-test-files",
      severity: "error",
      comment: "Production code never imports test files.",
      from: { pathNot: TEST_FILE },
      to: { path: TEST_FILE },
    },
  ],

  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|target|coverage)/|^src-tauri/|^contracts/fixtures/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types"],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
