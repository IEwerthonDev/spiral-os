import { createAgent, InMemoryAgentRepository, InMemoryApprovalRepository, InMemoryTaskRepository, makeUseCases } from "@spiral/domain";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

function setup() {
  const agents = new InMemoryAgentRepository([createAgent({ id: "a1", name: "Vendas", role: "vendas", model: "m" })]);
  const tasks = new InMemoryTaskRepository();
  const approvals = new InMemoryApprovalRepository();
  return createApp({ useCases: makeUseCases({ agents, tasks, approvals }), agents, tasks, approvals });
}

describe("HTTP", () => {
  it("lista agentes", async () => {
    const res = await setup().request("/api/agents");
    expect(res.status).toBe(200);
    expect(await res.json()).toHaveLength(1);
  });
  it("traduz DomainError em 422", async () => {
    const res = await setup().request("/api/agents", {
      method: "POST",
      body: JSON.stringify({ id: "a2", name: "x", role: "vendas", model: "m" }),
      headers: { "content-type": "application/json" },
    });
    expect(res.status).toBe(422);
  });
});
