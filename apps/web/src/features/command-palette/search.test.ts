import { describe, expect, it } from "vitest";
import { pushRecent } from "./recents.ts";
import { groupItems, normalize, rankItems, scoreItem } from "./search.ts";

const item = (title: string, keywords?: string) => (keywords ? { title, keywords } : { title });
const titles = (items: readonly { title: string }[]) => items.map((i) => i.title);

describe("normalize", () => {
  it("remove acentos e caixa", () => {
    expect(normalize("  Aprovações Pendentes ")).toBe("aprovacoes pendentes");
    expect(normalize("Conteúdo")).toBe("conteudo");
  });
});

describe("scoreItem", () => {
  it("ignora acentos nos dois lados", () => {
    expect(scoreItem("aprovacoes", item("Aprovações"))).not.toBeNull();
    expect(scoreItem("Conteúdo", item("conteudo"))).not.toBeNull();
  });

  it("exige todos os termos, em qualquer ordem", () => {
    expect(scoreItem("nova tarefa", item("Nova tarefa"))).not.toBeNull();
    expect(scoreItem("tarefa nova", item("Nova tarefa"))).not.toBeNull();
    expect(scoreItem("nova agente", item("Nova tarefa"))).toBeNull();
  });

  it("aceita letras próximas (fuzzy) só a partir de 3 caracteres", () => {
    expect(scoreItem("agnt", item("Agente"))).not.toBeNull();
    expect(scoreItem("hme", item("Home"))).not.toBeNull();
    expect(scoreItem("ae", item("Agente"))).toBeNull();
  });

  it("rejeita letras muito espalhadas", () => {
    expect(scoreItem("abc", item("a------b------c"))).toBeNull();
  });

  it("consulta vazia casa com tudo", () => {
    expect(scoreItem("   ", item("qualquer"))).toBe(0);
  });
});

describe("rankItems", () => {
  const items = [item("Refazer onboarding"), item("Audit"), item("Auditoria de agentes"), item("Novo agente"), item("Mapa")];

  it("consulta vazia mantém a ordem", () => {
    expect(titles(rankItems(items, ""))).toEqual(titles(items));
  });

  it("início de palavra mais perto do começo vence", () => {
    expect(titles(rankItems(items, "agente"))).toEqual(["Novo agente", "Auditoria de agentes"]);
  });

  it("início de palavra vale mais que meio de palavra", () => {
    const list = [item("Reaudit"), item("Ver audit")];
    expect(titles(rankItems(list, "audit"))).toEqual(["Ver audit", "Reaudit"]);
  });

  it("título exato e prefixo vencem", () => {
    expect(titles(rankItems(items, "audit"))[0]).toBe("Audit");
  });

  it("título pesa mais que palavra-chave", () => {
    const list = [item("Qualquer coisa", "mapa"), item("Mapa")];
    expect(titles(rankItems(list, "mapa"))).toEqual(["Mapa", "Qualquer coisa"]);
  });

  it("acha pela palavra-chave quando o título não casa", () => {
    expect(titles(rankItems([item("Nova tarefa", "criar adicionar")], "criar"))).toEqual(["Nova tarefa"]);
  });

  it("descarta o que não casa e é estável nos empates", () => {
    expect(rankItems(items, "zzzz")).toEqual([]);
    const tie = [item("Alfa agente"), item("Beta agente")];
    expect(titles(rankItems(tie, "agente"))).toEqual(["Alfa agente", "Beta agente"]);
  });
});

describe("groupItems", () => {
  type G = "a" | "b" | "c";
  const labels: Record<G, string> = { a: "A", b: "B", c: "C" };
  const rows: { group: G; n: number }[] = [
    { group: "b", n: 1 },
    { group: "a", n: 2 },
    { group: "b", n: 3 },
    { group: "b", n: 4 },
  ];

  it("segue a ordem dada, limita por grupo e omite grupos vazios", () => {
    const sections = groupItems(rows, ["a", "b", "c"], labels, 2);
    expect(sections.map((s) => s.group)).toEqual(["a", "b"]);
    expect(sections[1]?.items.map((r) => r.n)).toEqual([1, 3]);
    expect(sections[1]?.label).toBe("B");
  });
});

describe("pushRecent", () => {
  it("coloca no topo sem repetir e respeita o máximo", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(pushRecent(["a", "b", "c", "d", "e"], "f")).toEqual(["f", "a", "b", "c", "d"]);
    expect(pushRecent([], "x", 5)).toEqual(["x"]);
  });
});
