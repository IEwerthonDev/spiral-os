# Spiral OS — Brief de Implementação

## O que é
Camada de orquestração open source, local e sem mensalidade que transforma agentes de IA num time operável com estrutura, responsabilidade e fluxo. Roda local, dados nunca saem da máquina.

## Público
Freelancers, pequenas empresas e agências.

## Stack sugerida
- **Frontend**: Next.js + Tailwind CSS v4 + Framer Motion (efeitos)
- **Backend**: local, Node.js ou Python
- **Modelos**: agnóstico — suporta OpenBots (local), Anthropic API, OpenAI API, Ollama, qualquer endpoint OpenAI-compatível

---

## Arquivos neste export

### HTML das telas (Tailwind)
Cada arquivo é uma tela exportada com estrutura e estilos. Use como referência de layout, não como código final.

| Arquivo | Tela | Descrição |
|---------|------|-----------|
| `home.html` | Home | Command center — métricas, aprovações, estações de agente, handoffs |
| `roster.html` | Roster de Agentes | Grid 2×2 do elenco com status e stats |
| `mesa.html` | Mesa do Agente | Workspace individual — responsabilidades, tarefas, timeline |
| `kanban.html` | Fluxo/Kanban | Pipeline Lead→Cliente, 5 colunas com agente dono |
| `mapa.html` | Mapa de Agentes | Canvas espacial com nós, conexões e conversa entre agentes |
| `audit.html` | Audit Log | Timeline de tudo que cada agente fez, com raciocínio |
| `criar-agente.html` | Criar Agente | Formulário com papel, modelo, instruções, permissões |
| `config.html` | Configurações | Modelos configurados e status |
| `integracoes.html` | Integrações | Providers conectados e disponíveis |
| `onboarding.html` | Onboarding | First-run — templates de time |
| `notificacoes.html` | Notificações | Config de quando/como avisar |
| `handoff-modal.html` | Handoff | Modal de transferência entre agentes |
| `delete-modal.html` | Confirmar Exclusão | Modal destrutiva com confirmação |

### Screenshots
- `screenshots/` — 14 PNGs das telas desktop (2x)
- `screenshots-mobile/` — 9 PNGs das telas mobile (2x)

### Guia de efeitos visuais
- `../spiral-os-visual-effects.md` — 13 microinterações com código CSS/JS, prioridades e impacto

---

## Design Tokens

```css
:root {
  /* Backgrounds */
  --bg-root: #0B0A10;
  --bg-surface: #13111C;
  --bg-elevated: #1B1726;
  --bg-hover: #231E30;
  
  /* Borders */
  --border: #2A2537;
  --border-subtle: #1E1A28;
  
  /* Text */
  --text-primary: #F4F0FF;
  --text-secondary: #A8A1BA;
  --text-tertiary: #655E76;
  --text-on-accent: #0B0A10;
  
  /* Accent */
  --accent: #A855F7;
  --accent-dim: #2D1854;
  --accent-muted: #1A1030;
  
  /* Status */
  --status-working: #A855F7;
  --status-idle: #655E76;
  --status-approval: #FBBF24;
  --status-error: #F43F5E;
  
  /* Agent colors */
  --agent-vendas: #A855F7;
  --agent-atendimento: #60A5FA;
  --agent-conteudo: #F472B6;
  --agent-operacoes: #C084FC;
  
  /* Typography */
  --font-ui: 'Inter', sans-serif;
  --font-mono: 'JetBrains Mono', monospace;
  
  /* Spacing */
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 8px;
}
```

## Tipografia
- **UI**: Inter — pesos 400, 500, 600, 700
- **Mono**: JetBrains Mono — para IDs, modelos, timestamps, códigos de erro
- **Escala**: 8 / 9 / 10 / 11 / 12 / 13 / 14 / 16 / 18 / 20 / 22 / 28 / 36

## Regras de design
- Grid de 4/8px
- Border radius consistente: 3-4px para badges, 4-5px para botões, 6px para cards, 8px para estações
- Sem gradientes decorativos — gradientes só para glow funcional dos agentes
- Status SEMPRE com texto, nunca só cor
- Agente dono visível em qualquer tarefa ou etapa
- Cada agente tem cor fixa: Vendas=#A855F7, Atendimento=#60A5FA, Conteúdo=#F472B6, Operações=#C084FC

## Navegação
### Desktop
Top bar horizontal com tabs: Home | Agentes | Mapa | Fluxos | Audit | Config
Command bar (⌘K) + relógio

### Mobile
Top bar compacto + bottom tab bar: Home | Agentes | Mapa | Audit | Config

## Fluxos críticos
1. **Aprovar/Rejeitar** — banner na Home mostra raciocínio do agente + impacto + botões inline
2. **Handoff** — modal com seleção de destino, contexto escrito, itens transferidos
3. **Criar Agente** — formulário com papel, modelo, instruções e grid de permissões (autônomo/aprovação/bloqueado)
4. **Mapa** — canvas espacial com agentes como nós, conexões animadas, conversa no painel lateral, intervenção humana

## Ordem de implementação sugerida
1. Layout estático de todas as telas (usar os HTMLs como base)
2. Navegação funcional entre telas
3. Componentes reutilizáveis (TopBar, AgentCard, StatusBadge, etc.)
4. Efeitos visuais P0 (glow breathing, button feedback, status transitions)
5. Efeitos P1 (page transitions, skeleton loading, toasts)
6. Efeitos P2 (connection flow, hover reveal, counter animate)
7. Responsividade mobile
