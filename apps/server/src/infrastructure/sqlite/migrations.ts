import type { DatabaseSync } from "node:sqlite";

/**
 * Migrações em ordem. Cada uma roda uma vez, controlada por `PRAGMA user_version`.
 * Para mudar o schema, adicione uma nova entrada no fim; nunca edite as antigas.
 */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    model TEXT NOT NULL,
    instructions TEXT NOT NULL,
    status TEXT NOT NULL,
    permissions TEXT NOT NULL,
    last_activity_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    stage TEXT NOT NULL,
    status TEXT NOT NULL,
    handoffs TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX IF NOT EXISTS tasks_owner ON tasks(owner_id);
  CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    action TEXT NOT NULL,
    reasoning TEXT NOT NULL,
    impact TEXT NOT NULL,
    requested_at TEXT NOT NULL,
    state TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS activity (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    text TEXT NOT NULL,
    at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS activity_at ON activity(at);
  CREATE TABLE IF NOT EXISTS workload (
    agent_id TEXT PRIMARY KEY,
    current TEXT,
    started_at TEXT,
    queue INTEGER NOT NULL DEFAULT 0,
    progress REAL NOT NULL DEFAULT 0
  );
  `,
  // Aprovações que guardam uma execução de agente pendente e, depois de aprovada, o resultado.
  `
  ALTER TABLE approvals ADD COLUMN run_input TEXT;
  ALTER TABLE approvals ADD COLUMN run_capability TEXT;
  ALTER TABLE approvals ADD COLUMN run_result TEXT;
  ALTER TABLE approvals ADD COLUMN run_error TEXT;
  `,
  // Padrão local: modelos legados sem prefixo (openbot-local, claude-*, gpt-*) passam para o Ollama.
  `UPDATE agents SET model = 'ollama/llama3.2'
   WHERE model = 'openbot-local' OR (model NOT LIKE '%/%' AND (model LIKE 'claude-%' OR model LIKE 'gpt-%'));`,
  // Audit log: timeline append-only do que cada agente fez, com o raciocínio.
  `
  CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY,
    agent_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    summary TEXT NOT NULL,
    reasoning TEXT,
    detail TEXT,
    at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS audit_at ON audit_events(at DESC, id DESC);
  CREATE INDEX IF NOT EXISTS audit_agent ON audit_events(agent_id, at DESC);
  CREATE INDEX IF NOT EXISTS audit_kind ON audit_events(kind, at DESC);
  `,
  // Configuração pela interface: provedores de modelo (chave em texto, local) e preferências simples.
  `
  CREATE TABLE IF NOT EXISTS provider_configs (
    provider_id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL,
    base_url TEXT,
    api_key TEXT
  );
  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
  // Mapa de Agentes: destino dos eventos de audit (handoff), com preenchimento dos já gravados
  // a partir do texto "Handoff para <nome>: ...", e posição de cada nó no canvas.
  `
  ALTER TABLE audit_events ADD COLUMN target_id TEXT;
  UPDATE audit_events
     SET target_id = (SELECT a.id FROM agents a WHERE audit_events.summary LIKE 'Handoff para ' || a.name || ':%')
   WHERE kind = 'handoff' AND target_id IS NULL;
  CREATE TABLE IF NOT EXISTS map_positions (
    agent_id TEXT PRIMARY KEY,
    x REAL NOT NULL,
    y REAL NOT NULL
  );
  `,
  // Fila autônoma: política por agente (auto_run), campos da tarefa (instrução, ação, próximo agente,
  // resultado/erro) e o vínculo da aprovação com a tarefa que espera por ela.
  `
  ALTER TABLE agents ADD COLUMN auto_run INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE tasks ADD COLUMN description TEXT;
  ALTER TABLE tasks ADD COLUMN action TEXT;
  ALTER TABLE tasks ADD COLUMN next_agent_id TEXT;
  ALTER TABLE tasks ADD COLUMN result TEXT;
  ALTER TABLE tasks ADD COLUMN error TEXT;
  ALTER TABLE approvals ADD COLUMN task_id TEXT;
  `,
];

/** Aplica as migrações pendentes. `upTo` limita quantas rodam (testes que simulam um banco antigo). */
export function migrate(db: DatabaseSync, upTo = MIGRATIONS.length): void {
  const row = db.prepare("PRAGMA user_version").get();
  const current = Number(row?.user_version ?? 0);
  MIGRATIONS.slice(current, upTo).forEach((sql, i) => {
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${current + i + 1}`);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  });
}
