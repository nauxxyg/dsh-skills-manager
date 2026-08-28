/**
 * dsh-skills-manager client wrapper.
 *
 * tsdown emits the client as a plain ESM bundle. DSH's client module host
 * requires the client module to register via `window.__ModuleLoader__.load({
 * id, factory })`, where `factory(require)` returns `module.exports`. This
 * script post-processes `lib/client.mjs` (externals already kept as
 * `import ... from "react"` / `"react/jsx-runtime"`) into that format:
 *   - import "react" / "react/jsx-runtime"  -> require(...)
 *   - final `export { ... }`                -> `module.exports = { ... }`
 *   - wrap the whole body in `window.__ModuleLoader__.load({ id, factory })`
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = fileURLToPath(new URL("../lib/client.mjs", import.meta.url));
const ID = "dsh-skills-manager";

let code = readFileSync(out, "utf8");

// Drop the (now-inaccurate) sourcemap comment.
code = code.replace(/\n?\/\/# sourceMappingURL=.*$/m, "");

// Externals declared at the top of the ESM bundle -> factory `require`.
code = code.replace(
  /import\s+React\s+from\s+["']react["'];?/,
  'const React = require("react");',
);
code = code.replace(
  /import\s*\{([^}]*)\}\s*from\s*["']react\/jsx-runtime["'];?/,
  (m, names) => `const {${names}} = require("react/jsx-runtime");`,
);
code = code.replace(
  /import\s*\{([^}]*)\}\s*from\s*["']react-dom\/client["'];?/,
  (m, names) => `const {${names}} = require("react-dom/client");`,
);

// Final `export { NS, apply, inject };` -> module.exports.
code = code.replace(/\n?export\s*\{([^}]*)\}\s*;?\s*$/m, (m, names) => `\nmodule.exports = {${names}};`);

const wrapped = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(ID)},
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
${code}
    return module.exports;
  }
});
`;

writeFileSync(out, wrapped, "utf8");
console.log(`[wrap-client] wrote ${out} (__ModuleLoader__ format)`);
