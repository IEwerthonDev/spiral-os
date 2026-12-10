// `pnpm start`: build da web + bundle do servidor e sobe tudo num processo só em 127.0.0.1:4317 (ou PORT).
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

for (const filter of [["--filter", "@spiral/web", "build"], ["--filter", "@spiral/server", "bundle"]]) {
  const r = spawnSync(pnpm, filter, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const child = spawn(process.execPath, [`${root}apps/server/dist/server.cjs`], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, SPIRAL_WEB_DIR: `${root}apps/web/dist` },
});
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code) => process.exit(code ?? 0));