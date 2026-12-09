# Spiral OS

Camada de orquestração **local, open source e sem mensalidade** que transforma agentes de IA num time operável: cada agente tem papel, mesa, responsabilidades e permissões, e o humano continua no controle (aprovações, handoffs, visibilidade). Seus dados nunca saem da sua máquina.

> Status: MVP em construção. As 5 telas principais funcionam com dados locais de exemplo; a conexão com modelos reais vem a seguir (veja o [Roadmap](#roadmap)).

## Telas

| Tela | Rota | O que faz |
|---|---|---|
| Home (command center) | `/` | Status do time, aprovações pendentes com raciocínio do agente, estações, handoffs recentes |
| Agentes (roster) | `/agentes` | O elenco: papel, modelo, status, carga |
| Mesa do agente | `/agentes/:id` | Responsabilidades, tarefas, timeline e handoff explícito |
| Fluxos (kanban) | `/fluxos` | Pipeline Lead → Cliente com o agente dono de cada etapa |
| Criar agente | `/agentes/novo` | Papel, modelo, instruções e permissões (autônomo / aprovação / bloqueado) |

Referências de design em [`docs/design`](docs/design).

## Rodando

Requisitos: Node 22+ e pnpm.

```bash
pnpm install
pnpm dev          # web em http://localhost:5173 e API em http://127.0.0.1:4317
pnpm test         # testes de domínio e HTTP
pnpm typecheck
```

## Stack e por quê

| Camada | Escolha | Motivo |
|---|---|---|
| UI | React 19 + Vite | App local, sem SEO/SSR: Vite dá build em milissegundos e zero servidor de render |
| Estilo | Tailwind CSS v4 | Tokens de design viram classes (`bg-surface`, `text-secondary`) direto do `@theme` |
| Animação | Motion + CSS | CSS para efeitos contínuos (glow, pulse), Motion para layout e transições de página |
| API | Hono | Minúsculo, rápido, padrão Web (`fetch`), testável sem subir servidor |
| Domínio | TypeScript puro | Regras de negócio sem framework, compartilhadas entre web e servidor |
| Desktop (futuro) | Tauri | Empacota o mesmo app em binário leve, sem reescrever |

## Arquitetura

Monorepo com **Clean Architecture** e **DDD enxuto**. As dependências apontam sempre para dentro, em direção ao domínio.

```
packages/domain      ← regras de negócio (entidades, value objects, casos de uso, portas)
apps/server          ← adaptador HTTP (Hono) + composition root
apps/web             ← adaptador de UI (React), organizado por feature
docs/design          ← brief, guia de efeitos, telas de referência
```

- **Domínio** (`packages/domain`): `Agent`, `Task`, `Handoff`, `Approval`. Factories (`createAgent`) garantem que só existem objetos válidos; regras como "handoff exige contexto" e "tarefa avança uma etapa por vez" vivem aqui, uma vez só.
- **Portas** (`ports.ts`): interfaces `AgentRepository`, `TaskRepository`, `ApprovalRepository`. O domínio não sabe se os dados estão em memória, SQLite ou outro lugar.
- **Casos de uso** (`use-cases.ts`): orquestram entidades e portas (`registerAgent`, `handoff`, `decideApproval`).
- **Adaptadores**: `in-memory.ts` (testes e seed), servidor HTTP em `apps/server`, UI em `apps/web`.
- **Web por feature** (`apps/web/src/features/*`): cada tela é dona dos seus componentes; o que é compartilhado mora em `src/shared` (estado, UI base, utilitários).

## Boas práticas que este projeto segue

- **Clean Architecture**: domínio sem dependências externas; frameworks ficam nas bordas.
- **DDD pragmático**: linguagem ubíqua em português do negócio (agente, mesa, handoff, aprovação), entidades imutáveis, erros de domínio explícitos (`DomainError`).
- **Simplicidade primeiro (KISS/YAGNI)**: sem abstração antes da segunda necessidade. Um arquivo de casos de uso enquanto forem poucos.
- **Imutabilidade**: toda mudança de estado retorna um novo objeto; nada é mutado no lugar.
- **TypeScript estrito**: `strict`, `noUncheckedIndexedAccess`, sem `any`.
- **Testes no que importa**: regras de domínio e contrato HTTP têm testes (Vitest); a UI usa as mesmas funções de domínio, então as regras valem igual na tela e na API.
- **Local-first e privacidade**: servidor escuta só em `127.0.0.1`, CORS restrito a `localhost`, fontes empacotadas localmente (sem CDN).
- **Acessibilidade**: status sempre com texto (nunca só cor), foco visível, navegação por teclado, `prefers-reduced-motion` desliga animações.
- **Efeitos com função**: cada animação comunica estado (veja [`docs/design/visual-effects.md`](docs/design/visual-effects.md)).
- **Commits convencionais** e CI rodando typecheck e testes em todo PR.

## Roadmap

- [ ] Persistência em SQLite (adaptador para as portas existentes)
- [ ] Conectores de modelo: Anthropic, OpenAI, Ollama e qualquer endpoint OpenAI-compatível
- [ ] Web consumindo a API local em vez do seed
- [ ] Telas restantes: Mapa de agentes, Audit log, Configurações, Integrações, Onboarding
- [ ] Empacotamento desktop com Tauri

## Contribuindo

Leia o [CONTRIBUTING.md](CONTRIBUTING.md). Toda ajuda é bem-vinda, de typo a feature.

## Licença

[MIT](LICENSE)
