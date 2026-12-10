# Spiral OS

Camada de orquestração **local, open source e sem mensalidade** que transforma agentes de IA num time operável: cada agente tem papel, mesa, responsabilidades e permissões, e o humano continua no controle (aprovações, handoffs, visibilidade). Seus dados nunca saem da sua máquina.

> Status: MVP em construção. As 5 telas principais funcionam sobre a API local, com dados persistidos em SQLite; a conexão com modelos reais vem a seguir (veja o [Roadmap](#roadmap)).

## Telas

| Tela | Rota | O que faz |
|---|---|---|
| Home (command center) | `/` | Status do time, aprovações pendentes com raciocínio do agente, estações, handoffs recentes |
| Agentes (roster) | `/agentes` | O elenco: papel, modelo, status, carga |
| Mesa do agente | `/agentes/:id` | Responsabilidades, tarefas (com resultado/erro expansível e **Nova tarefa**), timeline e handoff explícito; **Trabalhar sozinho** (liga a fila autônoma) e **Processar próxima** |
| Mapa de Agentes | `/mapa` | Canvas com os agentes como nós (glow quando trabalhando, status em texto) e conexões pelo volume de handoffs; arraste nós (a posição é salva), dê zoom/pan, clique num nó para ver a conversa (handoffs e eventos) e use **Abrir mesa** / **Intervir**; arrastar um nó sobre outro abre o handoff da tarefa atual. No celular vira uma lista |
| Fluxos (kanban) | `/fluxos` | Pipeline Lead → Cliente com o agente dono de cada etapa e **Nova tarefa** por coluna; as telas se atualizam a cada 5 s enquanto há tarefa em andamento |
| Criar agente | `/agentes/novo` | Papel, modelo, instruções e permissões (autônomo / aprovação / bloqueado) |
| Config | `/config` | Abas **Modelos** (provedores com status, modelos disponíveis, chave/URL e "Testar conexão"), **Integrações** (conectados, disponíveis e "em breve") e **Notificações** (quando avisar) |
| Audit Log | `/audit` | Timeline por dia de tudo que cada agente fez, com raciocínio e detalhes (modelo, duração, tokens); filtros por agente e tipo |

**Paleta de comandos:** em qualquer tela, **Ctrl+K** (⌘K no Mac) ou o botão "Buscar..." do topo (no celular, o ícone de lupa) abre a busca global: ir para uma tela, abrir a Mesa de um agente ou de uma tarefa, aprovar/rejeitar pedidos pendentes e rodar ações (novo agente, nova tarefa, executar com um agente, refazer onboarding). Setas navegam, Enter executa, Esc fecha; a busca ignora acentos e os itens recentes aparecem quando o campo está vazio.

Referências de design em [`docs/design`](docs/design).

## Instalar

Baixe o instalador do seu sistema na página de [Releases](https://github.com/IEwerthonDev/spiral-os/releases/latest):

| Sistema | Arquivo |
|---|---|
| Windows | `.msi` ou `-setup.exe` |
| macOS (Apple Silicon) | `.dmg` |
| Linux | `.AppImage`, `.deb` ou `.rpm` |

Os instaladores ainda não são assinados: o Windows (SmartScreen) e o macOS (Gatekeeper) vão avisar que o app é de um desenvolvedor desconhecido. No macOS, clique com o botão direito em **Spiral OS** e escolha **Abrir** na primeira vez. O app abre uma janela com a interface e roda o servidor local por baixo (porta livre em `127.0.0.1`); os dados ficam no diretório de dados do app (SQLite). Para usar Anthropic/OpenAI, configure as chaves em **Config > Modelos**; o Ollama local funciona sem chave.

## Rodar do código

Requisitos: Node 22+ e pnpm.

```bash
pnpm install
pnpm start        # build da web + bundle do servidor; tudo em http://127.0.0.1:4317 (PORT=4338 pnpm start para outra porta)
pnpm dev          # desenvolvimento: web em http://localhost:5173 e API em http://127.0.0.1:4317
pnpm test         # testes de domínio e HTTP
pnpm typecheck
```

`pnpm start` roda num processo só: o servidor Hono serve a API e o build da web (`apps/web/dist`) com fallback SPA, pelo `SPIRAL_WEB_DIR`.

### App desktop (Tauri v2)

`apps/desktop` empacota a UI numa janela nativa; o servidor roda como *sidecar*, um executável único gerado com Node SEA a partir do bundle esbuild. Os instaladores são compilados no GitHub Actions (`.github/workflows/release.yml`) ao empurrar uma tag `v*`. Para compilar localmente você precisa de Rust e das [dependências do Tauri](https://v2.tauri.app/start/prerequisites/):

```bash
pnpm --filter @spiral/desktop icons         # gera os ícones a partir de apps/desktop/app-icon.png
pnpm --filter @spiral/desktop prepare:app   # build da web + sidecar para a sua plataforma
pnpm --filter @spiral/desktop tauri build
```
### Onde ficam os dados

Tudo fica num arquivo SQLite na sua máquina, usando o `node:sqlite` embutido no Node 22 (sem dependência nativa):

- Padrão: `~/.spiral-os/spiral.db` (a pasta é criada na primeira execução).
- Para usar outro arquivo: `SPIRAL_DB=/caminho/meu.db pnpm dev`. Com `SPIRAL_DB=:memory:` nada é gravado em disco (os testes usam assim).
- Com o banco vazio, a Home leva para o **onboarding** (`/onboarding`), onde você escolhe um modelo de time. Para popular um banco vazio com um time de exemplo (4 agentes, tarefas, aprovações), suba o servidor com `SPIRAL_SEED=1`. Para recomeçar do zero, apague o arquivo.
- O schema é criado por migrações simples em `apps/server/src/infrastructure/sqlite/migrations.ts` (versão em `PRAGMA user_version`).

A web não guarda estado próprio: carrega tudo de `/api` (o Vite faz proxy para `127.0.0.1:4317`) e, se o servidor estiver fora do ar, mostra um aviso com botão para tentar de novo.

| Endpoint | O que faz |
|---|---|
| `GET /api/agents` · `POST /api/agents` | Lista e cria agentes |
| `PUT /api/agents/:id` | Edita nome, papel, modelo, instruções e permissões (`{ name?, role?, model?, instructions?, permissions? }`); registra `agent_updated` |
| `DELETE /api/agents/:id?reassignTo=` | Exclui o agente. Com tarefas abertas, `reassignTo` (outro agente) é obrigatório (422 sem ele): cada tarefa vira um handoff registrado na tarefa e no audit, aprovações pendentes dele são rejeitadas e as concluídas acompanham quem recebe. Registra `agent_deleted` |
| `POST /api/onboarding/template` | Cria o time de um modelo (`{ template: "agencia" \| "freelancer" \| "ecommerce" \| "zero", model? }`); sem `model`, usa `ollama/llama3.2`. Agentes que já existem são mantidos: `{ created, skipped }` |
| `GET /api/tasks` · `POST /api/tasks` | Lista e cria tarefas (`{ title, ownerId, stage, description?, action?, nextAgentId? }`); nascem em `todo` e registram `task_created`. `action` é uma permissão (`send_email`, `edit_crm`...) que decide se o agente executa, pede aprovação ou recusa; `nextAgentId` recebe a tarefa quando ela terminar |
| `POST /api/agents/:id/process` | Roda agora a próxima tarefa `todo` do agente (a mais antiga): `{ outcome: "idle" \| "done" \| "awaiting_approval" \| "error", task?, approval?, handedOffTo? }`. 422 se o agente já está processando |
| `PUT /api/agents/:id/autorun` | Liga/desliga "trabalhar sozinho" (`{ enabled }`); também aceito em `POST`/`PUT /api/agents` como `autoRun` |
| `GET /api/worker` | Status do worker: `{ enabled, running, intervalMs, taskTimeoutMs, busyAgents, lastTickAt?, processed, failed, lastError? }` |
| `POST /api/tasks/:id/handoff` | Transfere a tarefa (`{ to, context }`) |
| `POST /api/tasks/:id/stage` | Move a tarefa uma etapa (`{ stage }`) |
| `GET /api/approvals` · `POST /api/approvals/:id/approved\|rejected` | Aprovações pendentes e decisão |
| `GET /api/activity` · `GET /api/workload` | Feed de atividade e carga por agente |
| `GET /api/settings/providers` · `PUT /api/settings/providers/:id` | Config dos 4 provedores (`{ enabled?, baseUrl?, apiKey? }`; `null` remove). A chave nunca volta inteira: só `hasKey` e `keyMask` (`sk-…abcd`) |
| `POST /api/settings/providers/:id/test` | Lista os modelos para validar a conexão (aceita `{ baseUrl?, apiKey? }` do formulário, ainda não salvos): `{ ok, models }` ou `{ ok: false, error }` |
| `GET/PUT /api/settings/notifications` | Preferências de aviso: `approvalPending`, `agentError`, `handoff` |
| `GET /api/map` | Grafo do Mapa: `{ nodes, edges, interactions }`. `nodes` = agentes com status, carga e `position?`; `edges` = `{ from, to, count, lastAt, active }` (`active` = handoff nos últimos 30 min), agregadas dos handoffs das tarefas e do audit log sem contar o mesmo evento duas vezes; `interactions` = últimos handoffs com o contexto |
| `PUT /api/map/positions` | Salva a posição dos nós: `{ positions: { [agentId]: { x, y } } }` (mescla com as já salvas) |
| `GET /api/audit?agent=&kind=&from=&to=&cursor=&limit=` | Audit log, mais recentes primeiro: `{ items, nextCursor? }` (`limit` 1 a 100, padrão 30) |

Regra de negócio violada responde `422`; corpo malformado, `400`.

### Fila autônoma e worker

Cada agente tem a política `autoRun` (padrão desligado; editável no formulário do agente e na Mesa, em **Trabalhar sozinho**). O caso de uso `processNextTask(agentId)` pega a tarefa `todo` mais antiga do agente, marca `in_progress` (carga e progresso na Mesa/Home), executa com o modelo do agente e salva `result` ou `error` na tarefa:

- sem `action`, ou ação **autônoma**: executa e conclui;
- ação com **aprovação**: cria uma Approval vinculada à tarefa (`awaiting_approval`); aprovar executa e conclui a tarefa, rejeitar a deixa com erro explicando;
- ação **bloqueada**: a tarefa vira `error` com o motivo, sem chamar o modelo;
- ao concluir, se a tarefa tem `nextAgentId` (ou a próxima etapa do fluxo tem um dono padrão, o agente com mais cards nela), há handoff automático com o resultado como contexto e a tarefa avança uma etapa. Sem permissão de handoff, a tarefa fica concluída e o motivo vai para o audit.

Tudo é registrado no audit log (`task_created`, `run`, `approval_requested`, `handoff`, `stage_moved`, `error`). O worker (`apps/server/src/infrastructure/worker.ts`) roda uma rodada a cada intervalo e processa no máximo uma tarefa por agente com `autoRun`, sem sobreposição; erros e timeouts ficam na tarefa e nunca derrubam o servidor.

| Variável | Padrão | O que faz |
|---|---|---|
| `SPIRAL_WORKER` | ligado | `0` desliga o loop (o "Processar próxima" manual continua funcionando) |
| `SPIRAL_WORKER_INTERVAL_MS` | `5000` | Intervalo entre rodadas |
| `SPIRAL_WORKER_TASK_TIMEOUT_MS` | `300000` | Tempo máximo de uma tarefa; depois disso o modelo é cancelado e a tarefa vira erro |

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

- **Domínio** (`packages/domain`): `Agent`, `Task`, `Handoff`, `Approval`, `AuditEvent`. Factories (`createAgent`) garantem que só existem objetos válidos; regras como "handoff exige contexto" e "tarefa avança uma etapa por vez" vivem aqui, uma vez só.
- **Portas** (`ports.ts`): interfaces `AgentRepository`, `TaskRepository`, `ApprovalRepository`, `ActivityRepository`, `WorkloadRepository`, `AuditRepository`, `SettingsRepository`. O domínio não sabe se os dados estão em memória, SQLite ou outro lugar.
- **Casos de uso** (`use-cases.ts`): orquestram entidades e portas (`registerAgent`, `applyTeamTemplate`, `updateAgent`, `deleteAgent`, `handoff`, `moveTask`, `decideApproval`). Os modelos de time vivem no domínio (`team-templates.ts`), com instruções e permissões por papel.
- **Adaptadores**: `in-memory.ts` (testes), SQLite em `apps/server/src/infrastructure/sqlite`, servidor HTTP em `apps/server`, UI em `apps/web` (cliente da API em `src/shared/api`).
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

## Modelos suportados

O domínio define a porta `ModelProvider` (`packages/domain/src/model.ts`); os adaptadores ficam em `apps/server/src/infrastructure/models/` e usam só `fetch` (sem SDKs). O modelo de cada agente é uma string `<provedor>/<modelo>`:

| Provedor | Exemplo de modelo | Variáveis de ambiente | Registrado quando |
|---|---|---|---|
| Anthropic | `anthropic/claude-sonnet-5-5` | `ANTHROPIC_API_KEY` | a chave existe |
| OpenAI | `openai/gpt-4.1` | `OPENAI_API_KEY` | a chave existe |
| OpenAI-compatível (LM Studio, vLLM, OpenRouter, OpenBots...) | `openai-compatible/qwen2.5-7b` | `OPENAI_COMPATIBLE_BASE_URL`, `OPENAI_COMPATIBLE_API_KEY` (opcional) | a URL existe |
| Ollama (local) | `ollama/llama3` | `OLLAMA_BASE_URL` (padrão `http://127.0.0.1:11434`) | sempre |

Copie [`.env.example`](.env.example) para `.env` (ou exporte as variáveis) antes de `pnpm dev`. As chaves nunca são logadas.

Também dá para configurar tudo pela interface, em **Config > Modelos** (sem reiniciar o servidor). A config salva fica no SQLite local (tabela `provider_configs`, chave em texto, no mesmo nível de confiança do `.env`) e **tem prioridade sobre o ambiente**, campo a campo: o `.env` preenche o que a salva não define, e um provedor desligado na interface some mesmo que o `.env` o configure. O registry de modelos é recriado a cada alteração, e o painel Executar e o Criar agente recarregam `/api/models` na hora.

Modelos legados sem prefixo são mapeados: `claude-sonnet`/`claude-opus`/`claude-haiku` → versão atual na Anthropic, `claude-*` → `anthropic/`, `gpt-*`/`o1..o9*` → `openai/`, qualquer outro → `ollama/`.

API:

- `GET /api/models`: provedores registrados e seus modelos (um provedor fora do ar aparece com `error`, sem derrubar os outros).
- `POST /api/agents/:id/run` com `{ "input": "..." }`: executa a tarefa com o modelo do agente; o system prompt vem do papel e das instruções. Erros de regra → 422, falha do provedor → 502.
- Com `"action"` (uma capacidade: `send_email`, `publish_content`...), a permissão do agente decide: `autonomous` executa (200), `approval` guarda o pedido numa aprovação pendente (202, corpo = aprovação) e `blocked` responde 422. Ao aprovar na Home, o servidor executa o pedido guardado e salva o resultado (`GET /api/approvals/:id`); rejeitar descarta. Sem `action` (só gerar texto) é sempre permitido.
- Os agentes de exemplo usam `ollama/llama3.2` (Ollama local); bancos antigos com modelos `openbot-local`, `claude-*` ou `gpt-*` sem prefixo são migrados para ele.

## Roadmap

- [x] Persistência em SQLite (adaptador para as portas existentes)
- [x] Conectores de modelo: Anthropic, OpenAI, Ollama e qualquer endpoint OpenAI-compatível
- [x] Web consumindo a API local em vez do seed
- [x] Tela para rodar tarefas com o modelo do agente (painel "Executar" na Mesa do agente)
- [x] Audit log: todo caso de uso (criar, editar e excluir agente, handoff, mover etapa, execução, aprovação) registra um `AuditEvent` (tipos `run`, `handoff`, `approval_requested`, `approval_decided`, `agent_created`, `agent_updated`, `agent_deleted`, `stage_moved`, `task_created`, `error`)
- [x] Onboarding com modelos de time (Agência, Freelancer, E-commerce, do zero), edição de agente (`/agentes/:id/editar`) e exclusão com confirmação e reatribuição das tarefas abertas
- [x] Config e Integrações: provedores de modelo configuráveis pela interface (chave, URL, testar conexão) e preferências de notificação (os avisos em si ainda não disparam)
- [x] Mapa de agentes: canvas com nós, conexões derivadas dos handoffs reais (tarefas + audit log), posições salvas no SQLite, painel de conversa e handoff por arraste
- [x] Fila autônoma: criar tarefa (Kanban e Mesa), `autoRun` por agente, `processNextTask` com permissões e handoff automático, worker no servidor (`SPIRAL_WORKER`, `SPIRAL_WORKER_INTERVAL_MS`)
- [x] Paleta de comandos (Ctrl/⌘ + K): busca fuzzy sem acento, recentes, aprovações e ações rápidas
- [x] Empacotamento desktop com Tauri (sidecar Node SEA) e Releases automáticas por tag

## Contribuindo

Leia o [CONTRIBUTING.md](CONTRIBUTING.md). Toda ajuda é bem-vinda, de typo a feature.

## Licença

[MIT](LICENSE)
