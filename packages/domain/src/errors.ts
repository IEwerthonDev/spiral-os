/** Erro de regra de negócio. Nunca carrega detalhes de infraestrutura. */
export class DomainError extends Error {
  override readonly name = "DomainError";
}
