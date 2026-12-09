import { serve } from "@hono/node-server";
import { makeUseCases } from "@spiral/domain";
import { createApp } from "./app.ts";
import { createSqliteRepositories, openDatabase, resolveDbPath } from "./infrastructure/sqlite/index.ts";
import { seedIfEmpty } from "./seed.ts";

// Composition root: o único lugar que escolhe implementações concretas.
const dbPath = resolveDbPath();
const db = openDatabase(dbPath);
const repos = createSqliteRepositories(db);
if (await seedIfEmpty(repos)) console.log("Banco vazio: dados de exemplo criados");

const app = createApp({ ...repos, useCases: makeUseCases({ ...repos, newId: () => crypto.randomUUID() }) });
const port = Number(process.env.PORT ?? 4317);

const server = serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Spiral OS server em http://127.0.0.1:${port} (dados em ${dbPath})`);
});

const shutdown = () => {
  server.close();
  db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
