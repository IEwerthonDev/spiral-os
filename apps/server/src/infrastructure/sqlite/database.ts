import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./migrations.ts";

export const IN_MEMORY = ":memory:";

/** Caminho do banco: SPIRAL_DB ou ~/.spiral-os/spiral.db. */
export function resolveDbPath(env: Record<string, string | undefined> = process.env): string {
  return env.SPIRAL_DB?.trim() || join(homedir(), ".spiral-os", "spiral.db");
}

/** Abre (criando a pasta se preciso) e aplica as migrações pendentes. */
export function openDatabase(path: string): DatabaseSync {
  if (path !== IN_MEMORY) mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  if (path !== IN_MEMORY) db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
}
