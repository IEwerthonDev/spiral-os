/** Busca fuzzy simples da paleta de comandos: sem acento, sem caixa, todos os termos precisam casar. */

export interface Searchable {
  readonly title: string;
  readonly keywords?: string;
}

/** Remove acentos (NFD), caixa e espaços das pontas. */
export const normalize = (s: string): string => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const WORD_BREAK = /[\s\-_/.:·]/;

/** Pontua um termo contra um texto normalizado; `null` = não casa. */
function scoreToken(token: string, text: string): number | null {
  const idx = text.indexOf(token);
  if (idx !== -1) {
    const base = idx === 0 ? 100 : WORD_BREAK.test(text.charAt(idx - 1)) ? 80 : 50;
    return base - Math.min(idx, 30) + (text === token ? 20 : 0);
  }
  if (token.length < 3) return null;
  // Subsequência ("agnt" → "agente"): aceita se as letras estão razoavelmente próximas.
  let pos = -1;
  let gaps = 0;
  for (const ch of token) {
    const next = text.indexOf(ch, pos + 1);
    if (next === -1) return null;
    if (pos !== -1) gaps += next - pos - 1;
    pos = next;
  }
  return gaps <= token.length ? 20 - gaps : null;
}

/** Pontuação de um item para a consulta; `null` se algum termo não casa. Palavras-chave valem menos que o título. */
export function scoreItem(query: string, item: Searchable): number | null {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0;
  const title = normalize(item.title);
  const keywords = item.keywords ? normalize(item.keywords) : "";
  let total = 0;
  for (const token of tokens) {
    const inTitle = scoreToken(token, title);
    const inKeywords = keywords ? scoreToken(token, keywords) : null;
    const best = Math.max(inTitle ?? -Infinity, inKeywords === null ? -Infinity : inKeywords - 25);
    if (best === -Infinity) return null;
    total += best;
  }
  return total;
}

/** Itens que casam, do melhor para o pior (empate mantém a ordem original). Consulta vazia devolve tudo na ordem. */
export function rankItems<T extends Searchable>(items: readonly T[], query: string): T[] {
  if (!normalize(query)) return [...items];
  const scored: { item: T; score: number; index: number }[] = [];
  items.forEach((item, index) => {
    const score = scoreItem(query, item);
    if (score !== null) scored.push({ item, score, index });
  });
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((s) => s.item);
}

export interface Section<T, G extends string> {
  readonly group: G;
  readonly label: string;
  readonly items: T[];
}

/** Agrupa na ordem dada, limita cada grupo e descarta os vazios. */
export function groupItems<T extends { group: G }, G extends string>(
  items: readonly T[],
  order: readonly G[],
  labels: Record<G, string>,
  maxPerGroup: number,
): Section<T, G>[] {
  return order
    .map((group) => ({ group, label: labels[group], items: items.filter((i) => i.group === group).slice(0, maxPerGroup) }))
    .filter((s) => s.items.length > 0);
}
