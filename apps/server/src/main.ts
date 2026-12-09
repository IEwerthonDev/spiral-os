import { serve } from "@hono/node-server";
import {
  createAgent,
  InMemoryAgentRepository,
  InMemoryApprovalRepository,
  InMemoryTaskRepository,
  makeUseCases,
} from "@spiral/domain";
import { createApp } from "./app.ts";

// Composition root: o único lugar que escolhe implementações concretas.
const agents = new InMemoryAgentRepository([
  createAgent({ id: "vendas", name: "Vendas", role: "vendas", model: "claude-sonnet" }),
  createAgent({ id: "atendimento", name: "Atendimento", role: "atendimento", model: "ollama/llama3" }),
]);
const tasks = new InMemoryTaskRepository();
const approvals = new InMemoryApprovalRepository();

const app = createApp({ useCases: makeUseCases({ agents, tasks, approvals }), agents, tasks, approvals });
const port = Number(process.env.PORT ?? 4317);

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Spiral OS server em http://127.0.0.1:${port}`);
});
