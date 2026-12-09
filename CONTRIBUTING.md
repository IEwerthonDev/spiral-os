# Como contribuir

Obrigado por querer ajudar o Spiral OS.

## Primeiros passos

1. Faça um fork e clone o repositório.
2. `pnpm install`
3. `pnpm dev` para subir web e API.
4. Crie uma branch a partir de `main`: `feat/mapa-de-agentes`, `fix/handoff-sem-contexto`.

### Rodando em portas próprias

Com o `pnpm dev` principal já aberto (5173/4317), dá para subir uma segunda instância, por exemplo para testar uma branch no navegador. O servidor lê `PORT` (padrão 4317), o Vite lê `SPIRAL_API_PORT` (a porta da API para onde faz proxy, padrão 4317), e `SPIRAL_DB` aponta para um banco separado:

```bash
PORT=4318 SPIRAL_DB=/tmp/teste.db pnpm --filter @spiral/server dev
SPIRAL_API_PORT=4318 pnpm --filter @spiral/web dev --port 5174
```

## Antes de abrir o PR

```bash
pnpm typecheck
pnpm test
```

Os dois precisam passar; o CI roda os mesmos comandos.

## Onde colocar cada coisa

| Você quer... | Vá para |
|---|---|
| Mudar uma regra de negócio (ex: quem pode fazer handoff) | `packages/domain/src`, com teste em `domain.test.ts` |
| Expor algo na API | `apps/server/src/app.ts` chamando um caso de uso, nunca regra direto na rota |
| Nova tela | `apps/web/src/features/<nome-da-feature>/` |
| Componente usado por várias telas | `apps/web/src/shared/ui/` |
| Nova persistência (SQLite, arquivo...) | Implemente as portas de `packages/domain/src/ports.ts` num novo adaptador |

Regra de ouro: **o domínio não importa nada de `apps/`** nem de frameworks.

## Estilo de código

- TypeScript estrito, sem `any`.
- Funções puras e objetos imutáveis no domínio.
- Componentes pequenos; se um arquivo passou de ~200 linhas, provavelmente dá para dividir.
- Use os tokens de design (`bg-surface`, `text-secondary`...) em vez de cores soltas.
- Status sempre com texto, nunca só cor.
- Textos da interface em português.

## Commits

Seguimos [Conventional Commits](https://www.conventionalcommits.org/pt-br/):

```
feat(web): adiciona tela de audit log
fix(domain): impede handoff para o mesmo agente
docs: explica adaptador SQLite
```

## Pull requests

- Um assunto por PR, de preferência pequeno.
- Descreva o que mudou e por quê; para UI, anexe um print.
- Referencie a issue, se houver (`Closes #12`).

## Reportando bugs e ideias

Abra uma issue com passos para reproduzir (bugs) ou o problema que a ideia resolve (features).

## Conduta

Seja gentil e construtivo. Críticas ao código, nunca às pessoas.
