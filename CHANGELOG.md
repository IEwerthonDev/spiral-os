# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versionamento [SemVer](https://semver.org/lang/pt-BR/).

## [0.1.0] - 2026-12-09

Primeira versão publicada: o Spiral OS como app instalável.

### Adicionado
- **Telas**: Home (command center), Agentes (roster), Mesa do agente, Fluxos (kanban), Criar/Editar agente, Mapa de Agentes, Audit Log, Config (Modelos, Integrações e Notificações) e Onboarding com modelos de time.
- **Aprovações**: ações sensíveis dos agentes ficam pendentes na Home com o raciocínio do agente; ao aprovar, o servidor executa o pedido guardado. Permissões por agente: autônomo, aprovação ou bloqueado.
- **Persistência em SQLite** local (`node:sqlite`, sem dependência nativa), com migrações simples.
- **Modelos**: Ollama (local), Anthropic, OpenAI e qualquer endpoint OpenAI-compatível, configuráveis pela interface.
- **Fila autônoma de tarefas**: worker no servidor, "Trabalhar sozinho" por agente, criação de tarefas e handoff automático.
- **Audit log** de tudo que os agentes fazem, com filtros por agente e tipo.
- **Modo produção em um processo**: `pnpm start` serve API e build da web em `127.0.0.1:4317`.
- **App desktop** (Tauri v2) para Windows, macOS e Linux, com o servidor como sidecar (Node SEA) e dados no diretório de dados do usuário; releases geradas no GitHub Actions ao empurrar uma tag `v*`.