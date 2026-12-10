// Prepara o que o Tauri empacota: build da web (vai como recurso) e o servidor como executável único (sidecar).
//
// Sidecar = Node SEA (single executable application): o bundle CJS do servidor é injetado numa cópia do
// binário do Node que está rodando este script. Precisa de Node 22+ (usar o mesmo major em todos os SO).
// O Tauri exige o nome com o target triple: src-tauri/binaries/spiral-server-<triple>[.exe].
import { execFileSync } from "node:child_process";
import { cpSync, chmodSync, copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const desktop = fileURLToPath(new URL("..", import.meta.url));
const repo = `${desktop}../../`;
const win = process.platform === "win32";
const mac = process.platform === "darwin";
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", shell: win, ...opts });

const TRIPLES = {
  "linux-x64": "x86_64-unknown-linux-gnu",
  "linux-arm64": "aarch64-unknown-linux-gnu",
  "darwin-x64": "x86_64-apple-darwin",
  "darwin-arm64": "aarch64-apple-darwin",
  "win32-x64": "x86_64-pc-windows-msvc",
  "win32-arm64": "aarch64-pc-windows-msvc",
};
const triple = process.env.TARGET_TRIPLE || TRIPLES[`${process.platform}-${process.arch}`];
if (!triple) throw new Error(`Plataforma não suportada: ${process.platform}-${process.arch}`);

// 1) Web como recurso do app (o sidecar serve esta pasta via SPIRAL_WEB_DIR).
console.log("> build da web");
run("pnpm", ["--filter", "@spiral/web", "build"], { cwd: repo });
const resources = `${desktop}src-tauri/resources/web`;
rmSync(resources, { recursive: true, force: true });
cpSync(`${repo}apps/web/dist`, resources, { recursive: true });

// 2) Servidor: bundle esbuild -> blob SEA -> cópia do node com o blob injetado.
console.log("> bundle do servidor");
run(process.execPath, [`${repo}apps/server/scripts/bundle.mjs`]);

const work = `${desktop}.sea`;
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
writeFileSync(
  `${work}/sea-config.json`,
  JSON.stringify({ main: `${repo}apps/server/dist/server.cjs`, output: `${work}/server.blob`, disableExperimentalSEAWarning: true }),
);
run(process.execPath, ["--experimental-sea-config", `${work}/sea-config.json`]);

const bin = `${desktop}src-tauri/binaries`;
mkdirSync(bin, { recursive: true });
const out = `${bin}/spiral-server-${triple}${win ? ".exe" : ""}`;
copyFileSync(process.execPath, out);
if (!win) chmodSync(out, 0o755);
if (mac) run("codesign", ["--remove-signature", out]);

console.log("> injetando o blob (postject)");
const inject = ["--yes", "postject@1.0.0-alpha.6", out, "NODE_SEA_BLOB", `${work}/server.blob`, "--sentinel-fuse", "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2"];
if (mac) inject.push("--macho-segment-name", "NODE_SEA");
run("npx", inject);
if (mac) run("codesign", ["--sign", "-", out]); // assinatura ad-hoc: o macOS exige alguma assinatura em binários arm64

rmSync(work, { recursive: true, force: true });
console.log(`sidecar pronto: ${out}`);