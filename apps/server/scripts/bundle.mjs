// Empacota o servidor (e @spiral/domain) num único arquivo CJS: apps/server/dist/server.cjs.
// CJS porque o Node SEA (executável único) só aceita script CommonJS. node:sqlite é built-in e fica de fora.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

await build({
  entryPoints: [`${root}src/main.ts`],
  outfile: `${root}dist/server.cjs`,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  minify: true,
  legalComments: "none",
  logLevel: "info",
  define: { "import.meta.url": "__importMetaUrl" },
  banner: { js: 'const __importMetaUrl = require("node:url").pathToFileURL(__filename).href;' },
});