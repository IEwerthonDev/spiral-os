# Spiral OS — Guia de Efeitos Visuais e Microinterações

> Este documento define todos os efeitos visuais, transições e microinterações do Spiral OS.
> Objetivo: criar uma experiência que transmita **vida, calor e controle** — o app respira junto com o time de agentes.
> Cada efeito tem um propósito funcional. Nenhum é decorativo.

---

## 1. PRINCÍPIOS

- **Funcional primeiro**: todo efeito comunica estado ou feedback. Se tirar o efeito e a informação se perde, ele é necessário. Se não, é decoração — remova.
- **Suave e orgânico**: durations entre 200ms-500ms, easing `ease-out` ou `cubic-bezier(0.16, 1, 0.3, 1)`. Nunca linear, nunca bounce.
- **Consistente**: o mesmo tipo de mudança usa o mesmo tipo de animação em toda a interface.
- **Respeita o sistema**: efeitos desligam automaticamente com `prefers-reduced-motion`.

---

## 2. AGENT GLOW — Respiração dos Agentes

### O que é
O glow (halo colorido) ao redor do avatar/estação de cada agente pulsa suavemente quando o agente está ativo (status: `trabalhando`).

### Onde usar
- **Home**: estações de agente no grid principal
- **Mapa de Agentes**: nós dos agentes no canvas
- **Roster**: cards de agente
- **Qualquer avatar** de agente ativo na interface

### Implementação
```css
@keyframes agent-breathe {
  0%, 100% { opacity: 0.15; transform: scale(1); }
  50% { opacity: 0.25; transform: scale(1.05); }
}

.agent-glow[data-status="working"] {
  animation: agent-breathe 3s ease-in-out infinite;
}

.agent-glow[data-status="idle"] {
  opacity: 0.05;
  animation: none;
}

.agent-glow[data-status="error"] {
  animation: agent-breathe 1.5s ease-in-out infinite; /* mais rápido = urgência */
  /* cor muda para vermelho via variável */
}
```

### Impacto
O usuário sente que os agentes estão **vivos** e trabalhando. É a diferença entre olhar para uma planilha e olhar para um painel de controle real. Quando um agente para (ocioso ou erro), a respiração para — e o olho nota imediatamente.

---

## 3. STATUS TRANSITIONS — Mudanças de Estado

### O que é
Quando uma tarefa ou agente muda de status (trabalhando → concluído, ocioso → trabalhando, etc.), a transição é suave com feedback visual.

### Onde usar
- **TaskRow**: mudança de cor de fundo e badge de status
- **AgentCard/Station**: mudança de glow, opacidade e status text
- **Kanban cards**: mover entre colunas
- **Status Strip** (Home): contadores atualizando

### Implementação
```css
/* Transição base para todos os elementos que mudam de estado */
.status-transition {
  transition: 
    background-color 300ms ease-out,
    border-color 300ms ease-out,
    opacity 300ms ease-out,
    transform 200ms ease-out;
}

/* Quando uma tarefa é concluída */
.task-row[data-completing] {
  animation: task-complete 500ms ease-out forwards;
}

@keyframes task-complete {
  0% { background: var(--bg-elevated); }
  30% { background: rgba(168, 85, 247, 0.08); } /* flash roxo sutil */
  100% { background: var(--bg-surface); opacity: 0.6; }
}

/* Quando uma tarefa entra em erro */
.task-row[data-error] {
  animation: task-error 400ms ease-out;
}

@keyframes task-error {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-3px); }
  40% { transform: translateX(3px); }
  60% { transform: translateX(-2px); }
  80% { transform: translateX(1px); }
}
```

### Impacto
O usuário **vê** as coisas acontecendo em tempo real sem precisar recarregar ou comparar. Cria confiança de que o sistema está funcionando. O micro-shake no erro chama atenção sem ser agressivo.

---

## 4. APPROVAL PULSE — Urgência Visível

### O que é
O banner de aprovações pendentes tem um pulso sutil na borda que se intensifica com o tempo. Quanto mais tempo uma aprovação espera, mais visível o pulso fica.

### Onde usar
- **Home**: banner "Precisa de você"
- **Mobile Home**: seção de aprovações
- **Badge de contagem** na nav (se implementado)

### Implementação
```css
.approval-banner {
  position: relative;
  overflow: hidden;
}

.approval-banner::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--status-approval), transparent);
  animation: approval-sweep 4s ease-in-out infinite;
}

@keyframes approval-sweep {
  0% { transform: translateX(-100%); opacity: 0; }
  50% { opacity: 1; }
  100% { transform: translateX(100%); opacity: 0; }
}

/* Urgência crescente baseada no tempo */
.approval-banner[data-wait-minutes="0-5"] .approval-sweep { animation-duration: 4s; }
.approval-banner[data-wait-minutes="5-15"] .approval-sweep { animation-duration: 3s; }
.approval-banner[data-wait-minutes="15+"] .approval-sweep { animation-duration: 2s; }
```

### Impacto
O usuário sente a **urgência** sem pop-ups ou notificações intrusivas. É como um colega que fica olhando pra você esperando uma resposta — sutil mas presente.

---

## 5. CONNECTION FLOW — Dados Fluindo no Mapa

### O que é
No Mapa de Agentes, as linhas de conexão entre agentes ativos mostram partículas/pontos fluindo na direção do handoff. Conexões inativas são estáticas.

### Onde usar
- **Mapa de Agentes** (desktop e mobile): conexões entre nós

### Implementação
```css
/* Partícula fluindo ao longo do path SVG */
.connection-active .flow-particle {
  offset-path: path('...');  /* mesmo path da conexão */
  animation: flow-along 3s linear infinite;
}

@keyframes flow-along {
  0% { offset-distance: 0%; opacity: 0; }
  10% { opacity: 1; }
  90% { opacity: 1; }
  100% { offset-distance: 100%; opacity: 0; }
}

/* Múltiplas partículas com delay */
.flow-particle:nth-child(2) { animation-delay: 1s; }
.flow-particle:nth-child(3) { animation-delay: 2s; }

/* Glow no path ativo */
.connection-active path {
  filter: drop-shadow(0 0 4px var(--agent-color));
  transition: filter 500ms ease-out;
}
```

### Impacto
O mapa parece **vivo** — dados estão fluindo entre os agentes. É visualmente hipnótico de um jeito que faz o usuário querer ficar olhando. Reforça o conceito de "time operando" vs. "chatbots isolados".

---

## 6. BUTTON FEEDBACK — Resposta Tátil

### O que é
Botões de ação (Aprovar, Rejeitar, Handoff) têm feedback imediato e satisfatório. Não é só mudar de cor — é uma micro-animação que confirma a ação.

### Onde usar
- **Botão Aprovar**: em todos os approval items
- **Botão Rejeitar**: em todos os approval items
- **Botão Confirmar Handoff**: no painel de handoff
- **Botão Salvar**: em formulários

### Implementação
```css
/* Press effect */
.btn-primary:active {
  transform: scale(0.97);
  transition: transform 100ms ease-out;
}

/* Aprovar — flash verde confirmando */
.btn-approve[data-approved] {
  animation: approve-flash 400ms ease-out forwards;
}

@keyframes approve-flash {
  0% { background: var(--accent); transform: scale(1); }
  30% { background: var(--accent); transform: scale(1.02); }
  100% { background: var(--accent-dim); transform: scale(1); }
}

/* Rejeitar — recuo sutil */
.btn-reject[data-rejected] {
  animation: reject-dismiss 300ms ease-out forwards;
}

@keyframes reject-dismiss {
  0% { transform: translateX(0); opacity: 1; }
  100% { transform: translateX(8px); opacity: 0.5; }
}

/* Após ação — o item de aprovação sai com collapse suave */
.approval-item[data-resolved] {
  animation: item-collapse 400ms ease-out forwards;
  animation-delay: 200ms;
}

@keyframes item-collapse {
  0% { max-height: 200px; opacity: 1; margin-bottom: 8px; }
  100% { max-height: 0; opacity: 0; margin-bottom: 0; padding: 0; }
}
```

### Impacto
Cada decisão se sente **definitiva e satisfatória**. O collapse do item após aprovação dá a sensação de "feito, próximo" — produtividade tangível. O scale no press dá a sensação de toque físico.

---

## 7. HOVER REVEAL — Informação Progressiva

### O que é
Elementos mostram informação adicional no hover, com aparição suave. Não é tooltip — é conteúdo que se revela no lugar.

### Onde usar
- **TaskRow**: hover revela o modelo que está executando e a hora de início
- **AgentCard (Roster)**: hover mostra "Ver mesa →" como ação
- **Kanban Card**: hover mostra agente dono e tempo restante estimado
- **Handoff Row**: hover mostra preview do contexto completo
- **Audit Log Entry**: hover expande o raciocínio completo

### Implementação
```css
.task-row .reveal-on-hover {
  opacity: 0;
  transform: translateY(2px);
  transition: opacity 200ms ease-out, transform 200ms ease-out;
}

.task-row:hover .reveal-on-hover {
  opacity: 1;
  transform: translateY(0);
}

/* O conteúdo default recua para dar espaço */
.task-row:hover .default-content {
  transform: translateX(-4px);
  transition: transform 200ms ease-out;
}
```

### Impacto
A interface parece **mais inteligente** — sabe o que mostrar e quando. Reduz a densidade visual no estado padrão sem esconder informação. O usuário sente que a interface "responde" ao interesse dele.

---

## 8. PAGE TRANSITIONS — Navegação Entre Telas

### O que é
Transições suaves entre páginas/abas, não cortes secos. O conteúdo novo desliza com fade, não aparece instantaneamente.

### Onde usar
- Navegação entre **Home → Agentes → Mapa → Fluxos → Config → Audit**
- Abertura de **modais** (Handoff, Delete)
- Navegação **mobile** entre abas

### Implementação
```css
/* Conteúdo novo entrando */
.page-enter {
  animation: page-in 300ms ease-out;
}

@keyframes page-in {
  0% { opacity: 0; transform: translateY(8px); }
  100% { opacity: 1; transform: translateY(0); }
}

/* Modal entrando */
.modal-overlay {
  animation: overlay-in 200ms ease-out;
}

@keyframes overlay-in {
  0% { opacity: 0; }
  100% { opacity: 1; }
}

.modal-panel {
  animation: panel-in 300ms cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes panel-in {
  0% { opacity: 0; transform: translateY(16px) scale(0.98); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
```

### Impacto
A navegação se sente **fluida e premium**. Elimina o "flash branco" de páginas carregando. O usuário sente que o app é rápido e polido mesmo quando não é.

---

## 9. COUNTER ANIMATE — Números Que Contam

### O que é
Quando métricas mudam (contadores na Home, stats no Roster), o número faz uma animação de contagem rápida ao invés de trocar instantaneamente.

### Onde usar
- **Home**: métricas "3 trabalhando", "2 aguardando", etc.
- **Roster**: stats "23 concluídas"
- **Kanban**: contadores de coluna
- **Filter Bar (Audit)**: contagem de resultados

### Implementação
```javascript
function animateCounter(element, from, to, duration = 400) {
  const start = performance.now();
  const update = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    element.textContent = Math.round(from + (to - from) * eased);
    if (progress < 1) requestAnimationFrame(update);
  };
  requestAnimationFrame(update);
}
```

### Impacto
Números que mudam "sozinhos" reforçam que o sistema está **vivo e atualizando em tempo real**. É um toque pequeno mas que comunica "coisas estão acontecendo agora".

---

## 10. FOCUS RING — Foco Visível com Personalidade

### O que é
Quando o usuário navega por teclado, o foco é um anel na cor do acento (roxo) com glow sutil. Não o outline azul padrão do browser.

### Onde usar
- **Todos os elementos interativos**: botões, inputs, cards clicáveis, tabs, links

### Implementação
```css
*:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--bg-root), 0 0 0 4px var(--accent);
}

/* Variante para campos de input */
input:focus-visible,
textarea:focus-visible {
  border-color: var(--accent);
  box-shadow: 0 0 0 1px var(--accent), 0 0 12px rgba(168, 85, 247, 0.1);
}
```

### Impacto
Acessibilidade com personalidade. O foco roxo com glow é bonito e funcional — o usuário sente que o app foi **feito com cuidado**, não só "funciona".

---

## 11. SKELETON LOADING — Carregamento Elegante

### O que é
Enquanto dados carregam, elementos aparecem como shapes cinza com um shimmer sutil. Não spinners, não telas em branco.

### Onde usar
- **Home**: ao carregar métricas e estações
- **Roster**: ao carregar lista de agentes
- **Mapa**: ao carregar posições dos agentes
- **Audit Log**: ao carregar timeline

### Implementação
```css
.skeleton {
  background: var(--bg-elevated);
  border-radius: 4px;
  position: relative;
  overflow: hidden;
}

.skeleton::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(168, 85, 247, 0.03),
    transparent
  );
  animation: shimmer 1.5s ease-in-out infinite;
}

@keyframes shimmer {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(100%); }
}
```

### Impacto
O app nunca parece "quebrado" ou "travado". O shimmer com toque de roxo mantém a identidade visual mesmo durante loading. O usuário sente que algo está acontecendo.

---

## 12. TOAST NOTIFICATIONS — Feedback Não-Intrusivo

### O que é
Notificações leves que aparecem no canto inferior direito (desktop) ou superior (mobile), com slide-in suave e auto-dismiss.

### Onde usar
- Após **aprovar/rejeitar** uma ação
- Após **handoff** confirmado
- Quando um agente **conclui** uma tarefa
- Quando um agente **encontra um erro**
- Após **salvar** configurações

### Implementação
```css
.toast {
  animation: toast-in 300ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

@keyframes toast-in {
  0% { transform: translateY(16px); opacity: 0; }
  100% { transform: translateY(0); opacity: 1; }
}

.toast[data-dismissing] {
  animation: toast-out 200ms ease-in forwards;
}

@keyframes toast-out {
  0% { transform: translateX(0); opacity: 1; }
  100% { transform: translateX(100%); opacity: 0; }
}

/* Progress bar no toast mostrando auto-dismiss */
.toast .progress {
  height: 2px;
  background: var(--accent);
  animation: toast-progress 5s linear forwards;
}

@keyframes toast-progress {
  0% { width: 100%; }
  100% { width: 0%; }
}
```

### Impacto
O usuário recebe **confirmação** de cada ação sem interromper o fluxo. A barra de progresso mostra que o toast vai sumir sozinho — não precisa fechar. Transmite eficiência.

---

## 13. DRAG AFFORDANCE — Handoff Visual por Arrastar

### O que é
No Mapa de Agentes, o usuário pode arrastar de um agente para outro para iniciar um handoff. Durante o arraste, uma linha segue o cursor com a cor do agente de origem.

### Onde usar
- **Mapa de Agentes**: arrastar entre nós
- **Kanban**: arrastar cards entre colunas (com agente dono mudando)

### Implementação
```css
/* Durante o drag */
.agent-node[data-dragging] {
  cursor: grabbing;
}

.drag-line {
  stroke: var(--agent-color);
  stroke-width: 2;
  stroke-dasharray: 6 4;
  animation: dash-flow 500ms linear infinite;
}

@keyframes dash-flow {
  0% { stroke-dashoffset: 0; }
  100% { stroke-dashoffset: -10; }
}

/* Agente destino quando hover durante drag */
.agent-node[data-drop-target] {
  transform: scale(1.05);
  transition: transform 200ms ease-out;
}

.agent-node[data-drop-target] .agent-glow {
  opacity: 0.4;
  transition: opacity 200ms ease-out;
}
```

### Impacto
O handoff se torna **físico e intuitivo**. Arrastar de um agente para outro é a metáfora perfeita de delegação. O dash animado mostra que é uma ação em progresso. O agente destino "acendendo" confirma que é um drop target válido.

---

## RESUMO DE PRIORIDADES

| Prioridade | Efeito | Impacto |
|-----------|--------|---------|
| **P0** | Agent Glow Breathe | Faz os agentes parecerem vivos |
| **P0** | Button Feedback | Cada ação se sente satisfatória |
| **P0** | Status Transitions | Mudanças são visíveis em tempo real |
| **P1** | Page Transitions | Navegação premium e fluida |
| **P1** | Skeleton Loading | Nunca parece quebrado |
| **P1** | Toast Notifications | Feedback sem interrupção |
| **P1** | Approval Pulse | Urgência sutil e crescente |
| **P2** | Connection Flow (Mapa) | Mapa vivo com dados fluindo |
| **P2** | Hover Reveal | Informação progressiva |
| **P2** | Counter Animate | Números que contam |
| **P2** | Focus Ring | Acessibilidade com personalidade |
| **P3** | Drag Affordance | Handoff por arraste (Mapa/Kanban) |

---

## VARIÁVEIS CSS DE REFERÊNCIA

```css
:root {
  --bg-root: #0B0A10;
  --bg-surface: #13111C;
  --bg-elevated: #1B1726;
  --bg-hover: #231E30;
  --border: #2A2537;
  --border-subtle: #1E1A28;
  --text-primary: #F4F0FF;
  --text-secondary: #A8A1BA;
  --text-tertiary: #655E76;
  --accent: #A855F7;
  --accent-dim: #2D1854;
  --accent-muted: #1A1030;
  --status-working: #A855F7;
  --status-idle: #655E76;
  --status-approval: #FBBF24;
  --status-error: #F43F5E;
  --agent-vendas: #A855F7;
  --agent-atendimento: #60A5FA;
  --agent-conteudo: #F472B6;
  --agent-operacoes: #C084FC;
  --font-ui: 'Inter', sans-serif;
  --font-mono: 'JetBrains Mono', monospace;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --duration-fast: 200ms;
  --duration-normal: 300ms;
  --duration-slow: 500ms;
}
```
