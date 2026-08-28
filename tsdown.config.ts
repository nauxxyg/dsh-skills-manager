import { defineConfig } from "tsdown";

/**
 * dsh-skills-manager build.
 *
 * The host bundle (`lib/index.mjs`) is a plain ESM entry. The client bundle
 * (`lib/client.mjs`) is wrapped by `scripts/wrap-client.mjs` into the DSH web
 * client-module format (`window.__ModuleLoader__.load({ id, factory })`).
 *
 * React / react-dom are peer deps shared with the host, so they stay external
 * (resolved as `require(...)` inside the factory).
 */
export default defineConfig({
  entry: {
    index: "src/index.ts",
    client: "src/client/index.tsx",
  },
  outDir: "lib",
  format: ["esm"],
  dts: true,
  clean: true,
  sourcemap: true,
  deps: {
    // Keep React and react-dom external so the client reuses the host's copies.
    neverBundle: [/^react$/, /^react\//, /^react-dom$/, /^react-dom\//, /^yaml$/, /^@deepseek-ai\/dsh-llm$/],
  },
});
