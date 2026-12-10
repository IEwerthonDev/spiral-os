import { serve } from "@hono/node-server";
import { makeSettingsUseCases, makeUseCases, ModelRegistry } from "@spiral/domain";
import { createApp } from "./app.ts";
import { envProviderConfigs, reloadModels } from "./infrastructure/models/registry.ts";
import { createSqliteRepositories, openDatabase, resolveDbPath } from "./infrastructure/sqlite/index.ts";
import { createWorker, DEFAULT_TASK_TIMEOUT_MS, DEFAULT_WORKER_INTERVAL_MS, positiveInt } from "./infrastructure/worker.ts";
import { seedIfEmpty } from "./seed.ts";

// Composition root: o único lugar que escolhe implementações concretas.
try {
  process.loadEnvFile(new URL("../../../.env", import.meta.url)); // .env na raiz do repo, opcional
} catch {
  // sem .env: usa só as variáveis já exportadas
}

const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const repos = createSqliteRepositories(db);
// Banco vazio abre o onboarding na web. Os dados de exemplo só entram se pedidos (SPIRAL_SEED=1).
if (process.env.SPIRAL_SEED === "1" && (await seedIfEmpty(repos))) console.log("Banco vazio: dados de exemplo criados");

// Provedores = ambiente + config salva na interface (a salva tem prioridade). Recriados quando a config muda.
const settingsUseCases = makeSettingsUseCases({ settings: repos.settings, envProviders: () => envProviderConfigs(process.env) });
const models = new ModelRegistry();
await reloadModels(models, settingsUseCases);
console.log(`Provedores de modelo: ${models.providers().map((p) => p.id).join(", ")}`);

const useCases = makeUseCases({ ...repos, models, newId: () => crypto.randomUUID() });
// Worker de tarefas: SPIRAL_WORKER=0 desliga o loop (o "Processar próxima" manual continua funcionando).
const worker = createWorker({
  agents: repos.agents,
  useCases,
  enabled: process.env.SPIRAL_WORKER !== "0",
  intervalMs: positiveInt(process.env.SPIRAL_WORKER_INTERVAL_MS, DEFAULT_WORKER_INTERVAL_MS),
  taskTimeoutMs: positiveInt(process.env.SPIRAL_WORKER_TASK_TIMEOUT_MS, DEFAULT_TASK_TIMEOUT_MS),
});
const app = createApp({ ...repos, models, settingsUseCases, useCases, worker });
const port = Number(process.env.PORT ?? 4317);

const server = serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Spiral OS server em http://127.0.0.1:${port} (dados em ${dbPath})`);
});
worker.start();

const shutdown = () => {
  worker.stop();
  server.close();
  db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
