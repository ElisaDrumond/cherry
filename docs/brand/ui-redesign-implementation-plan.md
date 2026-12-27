# Cherry: plano de implementação da reformulação visual

27 de dez. de 2026 · @Elisa

## Resumo

A reformulação cabe em 11 etapas na branch `feat/planning-ui-redesign`, só no aplicativo web, sem mudar API, banco ou dependências. Cada etapa termina com testes passando e um commit próprio. Nada chega à `main` antes da sua revisão final.

| Etapa | O que você vê ao final |
| --- | --- |
| 1. Base visual | Ícones, marcadores de estado e menus novos, ainda nas telas atuais |
| 2. Estrutura e navegação | Menu lateral com projetos por área, barra inferior no celular |
| 3. Projetos | Lista como padrão, cartões como alternativa, “Voltar para Projetos” |
| 4. Planos | Planos que expandem dentro do projeto, com tarefas à vista |
| 5. Tarefas | Concluir pela lista, painel lateral, “Marcar como pendente” |
| 6. Captura rápida | “Nova tarefa” abre e fecha sem perder o rascunho |
| 7. Formulários | Opções visíveis, calendário no formulário, aviso ao descartar |
| 8. Áreas | Linhas compactas com os projetos de cada área |
| 9. Conflitos | Edição preservada quando o registro mudou em outro lugar |
| 10. Conta e acesso | Três abas, confirmações e novo login sem perder a ação |
| 11. Verificação final | Documentação, acessibilidade e telas conferidas |

**Referências.** O visual e os textos vêm do [protótipo aprovado](https://claude.ai/artifact/AHTXbN3aJYVYRj2KLdfKsL). O que já existe e o que muda está no [inventário](https://claude.ai/artifact/UB8fgNMvhVQhzCqPT2MC3e). Quem executar lê os dois.

### O que fica de fora

- Total, concluídas, pendentes e percentual: continuam reservados à PLN-09.
- Datas da conta e fuso em “Visão geral”: aparecem no protótipo como proposta futura.
- Linha do tempo, calendário e Cleo: só a linha “Em breve” no menu, sem controle ativo.
- Mover tarefas entre planos: pertence à PLN-08.

### Diferenças em relação ao protótipo

- **Borda dos seletores.** O protótipo usa `#CFC2B8`, que não atinge o contraste 3:1 exigido pelo design system. O código usa `#8C7674`, um tom mais escuro.
- **Plano com mais de 25 tarefas.** A API entrega 25 por vez. O plano expandido mostra as primeiras 25 e o link “Ver todas as tarefas”, que abre o plano.
- **Novo login por e-mail.** A opção só aparece se a conta já tiver esse método, porque a API não envia link de entrada para contas sem ele.
- **Ícone do Google.** O protótipo não o desenha. O código usa o arquivo oficial, guardado no projeto.
- **Nome no e-mail de entrada.** O e-mail continua dizendo “a Cherry”, porque o texto está na API e este plano não a altera.

## Regras para todas as etapas

**Objetivo:** levar o protótipo aprovado ao aplicativo web, preservando todas as funcionalidades até a PLN-05.

**Arquitetura:** os hooks e clientes da API atuais permanecem. Mudam a apresentação, a navegação e o estado de tela, que passa a viver em `Workspace`. As abstrações novas têm pelo menos dois usos no plano.

**Tecnologias:** React 19.3.1, TypeScript 6.0.3, Vite 8.4.4, Tailwind 4.3.5, Vitest 5.1.2, Testing Library 16.3.3.

**Para quem executar:** usar `superpowers:subagent-driven-development` ou `superpowers:executing-plans`, etapa por etapa.

### Restrições

- Node 24.24.0 e pnpm 10.34.10. Nenhuma dependência nova.
- Código, nomes e commits em inglês. Interface e documentação em português.
- Commits atômicos no padrão Conventional Commits. Sem force push.
- Tokens só em `apps/web/src/shared/styles/styles.css`. Classes com prefixo `cherry-`.
- Paleta, Bodoni Moda e Manrope sem alteração. Títulos de tela em Bodoni Moda 34/42 px, ou 28/35 px até 760 px.
- Controles de 36 px com mouse e 44 px em toque ou até 760 px de largura.
- Contraste WCAG AA. Sem rolagem horizontal em 320 e 390 px. `prefers-reduced-motion` respeitado.
- Larguras de quebra: 1240, 980 e 760 px.
- Nenhum teste é desativado ou enfraquecido. Um seletor de teste muda só quando a interface aprovada muda.
- Cada etapa remove as classes CSS que deixou sem uso.

### Como verificar

- Durante a etapa: `pnpm --filter @cherry/web exec vitest run --dir src <arquivo>`.
- Ao fechar a etapa: `pnpm check`, com saída 0.
- Teste de navegador: `CHERRY_BROWSER_TESTS=1 pnpm test:database`. Ele exige Docker, então roda na sua máquina ou no CI da pull request.
- Ponto de partida: `pnpm check` passou em uma cópia do commit `e8394a5`, com 45 testes de hooks. O teste de navegador ainda não foi executado por mim.

Testes de componente ficam ao lado do arquivo, em `*.test.tsx`, com `// @vitest-environment jsdom` e `vi.mock` do cliente da API, como em `useTasks.test.ts`. A etapa 1 cria `apps/web/src/test/dialog.ts` com `installDialog(): void`, que define `showModal` e `close` apenas quando o jsdom não os oferece.

### Pontos de atenção

Cinco situações que o protótipo não resolve e que mais afetariam o uso. Cada uma tem teste na etapa indicada.

1. **Resposta perdida ao criar pela captura rápida:** o texto permanece e a mensagem pede para conferir a lista antes de repetir (etapa 6, relacionada à TD-004).
2. **Trocar de projeto pelo menu com um plano ou tarefa aberto:** nada do projeto anterior continua na tela (etapa 3).
3. **Entrar com outra conta durante o novo login:** a ação interrompida é descartada (etapa 10).
4. **Registro excluído enquanto era editado:** o formulário avisa que ele não existe mais e não oferece salvar por cima (etapa 9).
5. **Falha ao carregar os projetos do menu:** Inbox, Projetos, Áreas e Conta seguem funcionando (etapa 2).

## Etapa 1: base visual

Entrega os elementos que as outras etapas reutilizam. As telas atuais continuam iguais, exceto pelos ícones dos menus.

**Arquivos**

- Criar em `apps/web/src/shared/ui/`: `Icon.tsx`, `StatusGlyph.tsx`, `ActionsMenu.tsx`, `ActionsMenu.test.tsx`
- Criar: `apps/web/src/features/planning/status-tone.ts`, `apps/web/src/test/dialog.ts`
- Alterar: `PlanningActionsMenu.tsx`, `AreaActionsMenu.tsx`, `ProjectActionsMenu.tsx`, `styles.css`
- Teste: `apps/web/test/brand-contrast.test.mjs`

**Interfaces produzidas**

```ts
type IconName = "inbox" | "projects" | "areas" | "account" | "chevron" | "close"
  | "more" | "grip" | "plus" | "back" | "calendar" | "up" | "down";
function Icon(props: { name: IconName }): ReactElement; // SVG 18px, aria-hidden
type GlyphTone = "open" | "progress" | "done" | "cancelled" | "paused";
function StatusGlyph(props: { tone: GlyphTone }): ReactElement; // aria-hidden
const PROJECT_TONES: Record<ProjectStatus, GlyphTone>;
const OCCURRENCE_TONES: Record<OccurrenceStatus, GlyphTone>;
type MenuItem = { label: string; ariaLabel: string; onSelect: () => void;
  tone?: "danger"; disabled?: boolean };
function ActionsMenu(props: { id: string; triggerId: string; label: string;
  menuLabel: string; disabled: boolean; items: MenuItem[] }): ReactElement;
```

Tons: planejado e arquivado usam `open`; ativo e em andamento, `progress`; pausado, `paused`; concluído e concluída, `done`; a fazer, `open`; cancelada, `cancelled`.

Os traços dos ícones são os do protótipo, sem instalar a biblioteca Lucide. São 13 desenhos, e uma dependência não se justifica.

- [ ] **1.1 Escrever os testes do menu**

```tsx
test("opens with ArrowDown and focuses the first item")
  // document.activeElement === menuitem "Editar Projeto A"
test("arrows wrap and Escape returns focus to the trigger")
test("a disabled item is skipped by the arrows and never selected")
test("choosing an item closes the menu before calling onSelect once")
```

- [ ] **1.2 Acrescentar ao teste de contraste** os pares `text-secondary`/`surface-hover`, `text-primary`/`surface-selected`, `success-text`/`panel` e `warning-text`/`panel`, todos com mínimo 4,5.
- [ ] **1.3 Rodar os dois testes.** Devem falhar por módulo e tokens ausentes.
- [ ] **1.4 Implementar os componentes e os tokens** `--surface-hover: #f4efe8`, `--surface-selected: #f1e6e4`, `--line-strong: #d8ccc1`. Levar para `ActionsMenu` a lógica de teclado de `PlanningActionsMenu` e fazer os três menus atuais usarem o componente, com os mesmos `id` e `aria-label`.
- [ ] **1.5 Rodar `pnpm check`.** Saída 0.
- [ ] **1.6 Commit:** `feat(web): add shared icons, status glyphs and actions menu`

## Etapa 2: estrutura e navegação

Troca o menu atual pelo menu lateral bordô de 240 px, com projetos ativos agrupados por área. Até 760 px, uma barra inferior mostra Inbox, Projetos, Áreas e Conta.

**Arquivos**

- Criar em `apps/web/src/features/workspace/`: `Workspace.tsx` (extraído de `Authentication.tsx`), `WorkspaceSidebar.tsx`, `WorkspaceTabs.tsx`, `WorkspaceSidebar.test.tsx`
- Criar em `features/planning/`: `project-tree.ts`, `usePlanningIndex.ts`, `usePlanningIndex.test.ts`
- Alterar: `Layout.tsx`, `Authentication.tsx`, `App.tsx`, `useProjects.ts`, `useAreas.ts`, `projects-api.ts`, `styles.css`
- Teste: `apps/web/test/project-tree.test.mjs`, `apps/api/test/browser-smoke.mjs`, `tasks-browser.mjs`, `action-plans-browser.mjs`

**Interfaces produzidas**

```ts
// projects-api.ts: limit 100, follows nextCursor, rejects a repeated cursor
function listAllProjects(status: ProjectFilter): Promise<Project[]>;
// project-tree.ts
type ProjectGroup = { id: string; name: string; color: string | null; projects: Project[] };
function groupActiveProjects(projects: Project[], areas: Area[]): ProjectGroup[];
// usePlanningIndex.ts
function usePlanningIndex(onSessionEnded: () => void): {
  projects: Project[]; areas: Area[]; loading: boolean; error: string; reload: () => void };
// Workspace.tsx keeps WorkspaceView from Layout and owns:
type Place = { view: WorkspaceView; projectId: string | null };
```

`useProjects` e `useAreas` recebem um último parâmetro `onChanged: () => void`, chamado após cada alteração confirmada. `Workspace` passa `reload` do índice.

- [ ] **2.1 Testar o agrupamento**

```js
test("keeps area order, hides projects that are not active")
test("an archived area appears only when it has an active project")
test("projects without area come last, under 'Sem área'")
  // the group is omitted when it would be empty
```

- [ ] **2.2 Testar o índice:** lê mais de uma página; 401 encerra a sessão; falha define `error` “Não foi possível carregar seus projetos.” e `reload` recupera.
- [ ] **2.3 Testar o menu lateral**

```tsx
test("marks the open project with aria-current='page'")
test("an area collapses with aria-expanded and keeps its projects out of the tab order")
test("a failed project list keeps Inbox, Projetos, Áreas and Conta working")
  // shows the error and the button "Tentar novamente"
```

- [ ] **2.4 Rodar.** Devem falhar por módulos ausentes.
- [ ] **2.5 Extrair `Workspace`** sem mudar comportamento e confirmar os 45 testes de hooks.
- [ ] **2.6 Implementar índice, agrupamento, menu e barra.** `Layout` recebe `navigation: ReactNode` e `tabs: ReactNode` e não importa nada de `features`. A rolagem continua sendo a da janela; o menu usa `position: sticky` e `height: 100dvh`. A conta fica no rodapé, com o e-mail.
- [ ] **2.7 Mostrar a conexão só quando falha**, com o texto “Sem conexão com o Cherry. Verifique sua internet e recarregue a página.”
- [ ] **2.8 Atualizar os testes de navegador:** `.cherry-mobile-nav` deixa de ser `select`; a navegação passa por botões com `data-view="projects|inbox|areas|overview"`. Manter as verificações em 320 e 390 px.
- [ ] **2.9 Rodar `pnpm check` e fazer o commit:** `feat(web): add workspace sidebar and mobile tabs`

## Etapa 3: projetos

A lista passa a ser o padrão, com cartões como alternativa. O retorno diz para onde leva e devolve a posição de rolagem.

**Arquivos**

- Criar: `apps/web/src/shared/ui/BackLink.tsx`, `features/planning/projects/ProjectRow.tsx`, `ProjectsPanel.test.tsx`
- Alterar em `projects/`: `ProjectsPanel.tsx`, `ProjectsToolbar.tsx`, `ProjectsList.tsx`, `ProjectCard.tsx`, `ProjectDetail.tsx`, `useProjects.ts`; também `Workspace.tsx` e `styles.css`
- Teste: `browser-smoke.mjs`, `action-plans-browser.mjs`, `tasks-browser.mjs`

**Interfaces**

- Consome: `Place`, `StatusGlyph`, `PROJECT_TONES`.
- Produz:

```ts
function BackLink(props: { label: string; disabled?: boolean; onClick: () => void }): ReactElement;
// ProjectsPanel gains:
{ projectId: string | null; onOpenProject: (id: string | null) => void }
```

`selectedId` sai do estado interno de `useProjects` e vira argumento, para que o menu lateral e o painel tenham uma só fonte.

- [ ] **3.1 Escrever os testes**

```tsx
test("opens as a list and switches to cards with aria-pressed")
test("'Voltar para Projetos' restores filters, scroll and focus")
  // window.scrollTo called with the saved y only after the list has loaded
test("from a plan, the link reads 'Voltar para Projeto A'")
test("changing projectId from outside closes the open plan and its dialogs")
  // no title, plan or task of the previous project remains
```

- [ ] **3.2 Rodar.** Devem falhar.
- [ ] **3.3 Implementar a lista:** linhas de 56 px com cor, nome, objetivo, área, período, prioridade e estado, agrupadas por estado. Até 760 px, linhas de 68 px sem a escolha de cartões.
- [ ] **3.4 Implementar o retorno:** guardar `window.scrollY` ao abrir um projeto pela lista. Quem chega pelo menu lateral volta ao topo.
- [ ] **3.5 Refazer o cabeçalho do projeto** com objetivo, descrição, estado, área, período e prioridade em uma linha.
- [ ] **3.6 Atualizar os seletores de navegador** que usam `.cherry-project-back`. O nome “Ver projeto …” continua.
- [ ] **3.7 Rodar `pnpm check` e fazer o commit:** `feat(web): list projects by default with explicit back navigation`

**Parada para sua revisão:** capturas de computador e celular da estrutura e de Projetos, antes de seguir.

## Etapa 4: planos expansíveis

Cada plano abre no próprio projeto e mostra suas tarefas. O nome continua abrindo a tela do plano.

**Arquivos**

- Criar em `action-plans/`: `usePlanDisclosure.ts`, `PlanTasks.tsx`, `ActionPlansList.test.tsx`
- Alterar: `ActionPlansSection.tsx`, `ActionPlansList.tsx`, `ActionPlanScreen.tsx`, `TasksSection.tsx`, `PlanningActionsMenu.tsx`, `styles.css`
- Teste: `action-plans-browser.mjs`, `tasks-browser.mjs`

**Interfaces**

- Consome: `ActionsMenu`, `StatusGlyph`, `useTasks`, `useActionPlans.moveAdjacent(plan, -1 | 1)`.
- Produz:

```ts
function usePlanDisclosure(planIds: string[]): {
  isOpen: (id: string) => boolean; wasOpened: (id: string) => boolean;
  allOpen: boolean; toggle: (id: string) => void; toggleAll: () => void };
function PlanTasks(props: { plan: ActionPlan; timezone: string; readOnlyReason: string;
  onOpenPlan: () => void; onSessionEnded: () => void;
  onNotice: (message: string) => void }): ReactElement;
// PlanningActionsMenu gains:
{ onMoveUp?: () => void; onMoveDown?: () => void }
```

Vários planos podem estar abertos ao mesmo tempo, então os `id` fixos de `TasksSection` ganham o escopo: `tasks-{planId}` e `tasks-inbox`, e o mesmo para título, botão e filtros.

- [ ] **4.1 Escrever os testes**

```tsx
test("a plan loads its tasks only when first expanded")
  // listOccurrences: 0 calls, then 1; collapsing and reopening keeps 1
test("'Expandir tudo' becomes 'Recolher tudo' and is absent without plans")
test("an expanded plan without tasks says 'Nenhuma tarefa neste plano ainda.'")
test("a next page shows 'Ver todas as tarefas', which opens the plan")
test("'Mover para cima' is disabled on the first plan of the first page")
test("two expanded plans produce no duplicate ids")
```

- [ ] **4.2 Rodar.** Devem falhar.
- [ ] **4.3 Implementar** a linha de 48 px com alça, seta, nome, período, estado e menu. A seta tem `id` `plan-toggle-{id}`, `aria-expanded` e o nome “Expandir {plano}” ou “Recolher {plano}”.
- [ ] **4.4 Preservar a reordenação** por arraste e setas com planos expandidos. O alvo do arraste é o cabeçalho do plano, não a lista de tarefas.
- [ ] **4.5 Atualizar os testes de navegador:** os seletores `#tasks` e `#new-task-button` ganham o escopo. Acrescentar expandir, recolher e mover pelo menu.
- [ ] **4.6 Rodar `pnpm check` e fazer o commit:** `feat(web): expand action plans inside the project`

**Custo conhecido:** “Expandir tudo” faz uma consulta por plano, até 25 por página. Uma consulta única exigiria mudar a API e só se justifica se a tela ficar lenta.

## Etapa 5: tarefas

Tarefas viram linhas de 44 px, concluídas direto na lista. O detalhe abre em um painel lateral de 400 px, ou em tela cheia até 760 px.

**Arquivos**

- Criar em `tasks/`: `TaskRow.tsx`, `TaskPanel.tsx`, `task-selection.ts`, `useTaskActions.ts`, `TasksSection.test.tsx`
- Alterar: `TasksSection.tsx`, `TaskDialogs.tsx`, `TaskDetails.tsx`, `task-labels.ts`, `useTasks.ts`, `PlanTasks.tsx`, `InboxPanel.tsx`, `Workspace.tsx`, `styles.css`
- Teste: `useTasks.test.ts`, `tasks-browser.mjs`

**Interfaces**

- Consome: `StatusGlyph`, `OCCURRENCE_TONES`, os `id` com escopo da etapa 4.
- Produz:

```ts
// task-selection.ts: React context owned by Workspace; one open task at a time
type TaskSelection = { taskId: string | null; select: (id: string | null) => void;
  slot: HTMLElement | null };
function useTaskSelection(): TaskSelection;
// useTaskActions.ts: rules shared by the plan, the Inbox and the expanded plan
function useTaskActions(state: ReturnType<typeof useTasks>): {
  modal: TaskModal | null; close: () => void;
  toggleDone: (task: Task) => Promise<void>;
  changeStatus: (task: TaskDetail, status: OccurrenceStatus) => void };
function TaskRow(props: { task: Task; disabled: boolean; readOnly: boolean; selected: boolean;
  onToggle: () => void; onOpen: () => void; menu: ReactNode }): ReactElement;
```

O painel é desenhado em `slot` com `createPortal`, para que a seção dona da tarefa continue dona das alterações.

- [ ] **5.1 Escrever os testes**

```tsx
test("the row control completes a task and announces 'Tarefa concluída.'")
test("completing with reserved sessions asks before saving")
  // futureSessions: 2 -> dialog open, updateOccurrence not called
test("the control on a done or cancelled task reopens it as TODO")
test("an in-progress task offers 'Marcar como pendente'")
  // notice: "Tarefa marcada como pendente."
test("opening another task replaces the panel content")
test("Escape closes the panel and returns focus to the row")
test("an archived plan shows the control disabled and no actions")
```

- [ ] **5.2 Rodar.** Devem falhar.
- [ ] **5.3 Trocar os textos** em `task-labels.ts` e `useTasks.ts`: “Voltar para a fazer” vira “Marcar como pendente”. O aviso é o mesmo ao reabrir. O nome do estado continua “A fazer”.
- [ ] **5.4 Implementar linha, ações e painel.** Antes de concluir pela lista, `loadOccurrence` consulta as sessões futuras. O foco vai ao título do painel. Até 760 px, o restante da tela fica `inert`.
- [ ] **5.5 Remover o tipo `view` de `TaskModal`.** Editar, arquivar e confirmar estado continuam em janela.
- [ ] **5.6 Atualizar `tasks-browser.mjs`:** o detalhe passa de `dialog:modal` para `#task-panel`. Manter as verificações do checklist e da data de conclusão.
- [ ] **5.7 Rodar `pnpm check` e fazer o commit:** `feat(web): complete tasks from the list and show details in a side panel`

## Etapa 6: captura rápida

“Nova tarefa” abre e fecha um campo na própria lista. Cada plano e a Inbox guardam o próprio rascunho enquanto o aplicativo estiver aberto; recarregar a página descarta os rascunhos.

**Arquivos**

- Criar em `tasks/`: `task-drafts.ts`, `QuickCapture.tsx`, `QuickCapture.test.tsx`
- Alterar: `TasksSection.tsx`, `TaskForm.tsx`, `TaskDialogs.tsx`, `Workspace.tsx`, `styles.css`
- Teste: `tasks-browser.mjs`

**Interfaces**

- Consome: `useTasks.save(fields)`.
- Produz:

```ts
// scope = actionPlanId ?? "inbox"; React context owned by Workspace
type TaskDrafts = { read: (scope: string) => string;
  write: (scope: string, title: string) => void };
function useTaskDrafts(): TaskDrafts;
function QuickCapture(props: { scope: string; pending: boolean; error: string;
  onAdd: (title: string) => Promise<boolean>; onDetails: (title: string) => void;
  onClose: () => void }): ReactElement;
// TaskForm gains:
{ initialTitle?: string }
```

- [ ] **6.1 Escrever os testes**

```tsx
test("the button toggles the field and reads 'Continuar rascunho' while text is kept")
test("closing with text announces 'Rascunho guardado. Abra Nova tarefa para continuar.'")
test("'Descartar rascunho' clears the text; without text the button reads 'Cancelar'")
test("drafts of two plans never mix")
test("adding clears the field, keeps it open and focused")
test("a failed creation keeps the text and asks to check the list first")
  // useTasks reloads the list; createTask called exactly once
test("'Mais detalhes' opens the full form with the title filled in")
```

- [ ] **6.2 Rodar.** Devem falhar.
- [ ] **6.3 Implementar.** A captura envia `{ title, notes: null, dueDate: null, priority: null, estimateMinutes: null, checklist: [] }`. Escape fecha e guarda. O campo aceita 120 caracteres e ignora texto só com espaços.
- [ ] **6.4 Limpar o rascunho** quando o formulário completo salvar a tarefa. Cancelar o formulário mantém o rascunho original.
- [ ] **6.5 Atualizar o teste de navegador** para criar uma tarefa pela captura e outra por “Mais detalhes”.
- [ ] **6.6 Rodar `pnpm check` e fazer o commit:** `feat(web): capture tasks inline and keep drafts`

## Etapa 7: formulários

Os quatro formulários passam a usar a mesma janela, com área, estado e prioridade à vista. Fechar com alterações pede confirmação.

**Arquivos**

- Criar em `apps/web/src/shared/ui/`: `FormDialog.tsx`, `OptionChips.tsx`, `FormDialog.test.tsx`, `OptionChips.test.tsx`
- Alterar: `Modal.tsx`, `ColorPicker.tsx`, `AreaForm.tsx`, `ProjectForm.tsx`, `ActionPlanForm.tsx`, `TaskForm.tsx`, `ProjectPeriodFields.tsx`, `ProjectPriority.tsx`, `TaskChecklistField.tsx`, os três `*Dialogs.tsx`, `AreasPanel.tsx`, `styles.css`
- Teste: os três arquivos de navegador

**Interfaces produzidas**

```ts
function OptionChips<T extends string>(props: { legend: string; name: string; value: T;
  options: { value: T; label: string; color?: string | null }[]; disabled?: boolean;
  onChange: (value: T) => void }): ReactElement; // native radio inputs in a fieldset
function FormDialog(props: { title: string; titleId: string; dirty: boolean; pending: boolean;
  submitLabel: string; notice?: ReactNode; error: string; onDismissError: () => void;
  onSubmit: () => void; onClose: () => void; children: ReactNode }): ReactElement;
```

Cada formulário calcula `dirty` comparando os campos que enviaria com os iniciais. `notice` fica reservado ao aviso de conflito da etapa 9.

- [ ] **7.1 Escrever os testes**

```tsx
test("arrows change the option and the group has its legend as name")
test("closing a clean form does not ask")
test("closing or pressing Escape with changes asks 'Descartar o que você preencheu?'")
  // staying keeps every value; discarding calls onClose once
test("typing and undoing a change leaves the form clean")
test("while pending, neither Escape nor the close button acts")
test("an error stays inside the dialog and keeps the values")
```

- [ ] **7.2 Rodar.** Devem falhar.
- [ ] **7.3 Implementar a janela** com cabeçalho e rodapé fixos, 560 px de largura e tela cheia até 760 px. O clique fora não fecha.
- [ ] **7.4 Converter os formulários.** Um campo desconhecido, como uma prioridade antiga fora da lista, é preservado como hoje.
- [ ] **7.5 Abrir o calendário dentro do formulário**, logo abaixo do campo, sem camada sobreposta. Escape fecha primeiro o calendário. As regras de mês, dia e início no passado não mudam.
- [ ] **7.6 Atualizar os testes de navegador** que preenchem `select` de área, estado e prioridade. Manter os `id` dos campos de texto.
- [ ] **7.7 Rodar `pnpm check` e fazer o commit:** `feat(web): unify forms with visible options and a discard prompt`

**Parada para sua revisão:** capturas de planos, tarefas, captura rápida e formulários.

## Etapa 8: áreas

A página fica mais compacta e mostra os projetos de cada área. O visual aprovado de cor, nome, alça e menu permanece.

**Arquivos**

- Criar em `features/planning/`: `AreaProjects.tsx`, `AreasPanel.test.tsx`
- Alterar: `AreasPanel.tsx`, `AreaActionsMenu.tsx`, `Workspace.tsx`, `styles.css`
- Teste: `browser-smoke.mjs`

**Interfaces**

- Consome: `usePlanningIndex().projects`, `ActionsMenu`.
- Produz:

```ts
function AreaProjects(props: { projects: Project[];
  onOpenProject: (id: string) => void; onShowAll: () => void }): ReactElement | null;
// AreasPanel gains:
{ projects: Project[]; onOpenProject: (id: string) => void;
  onShowProjects: (areaId: string) => void }
```

Os projetos vêm do índice da etapa 2, sem consulta por área. Entram os não arquivados, na ordem da API.

- [ ] **8.1 Escrever os testes**

```tsx
test("an area with 5 projects lists 3 and 'e mais 2'")
test("'e mais 2' opens Projetos filtered by that area")
test("an area without projects shows no empty line")
test("'Mover para cima' and 'Mover para baixo' reorder and keep focus on the row")
test("archived areas offer no move")
test("when the project index fails, the areas still list and reorder")
```

- [ ] **8.2 Rodar.** Devem falhar.
- [ ] **8.3 Implementar** linhas de 42 px, filtro no cabeçalho e largura máxima de 880 px. Em toque, linhas e controles sobem para 44 px.
- [ ] **8.4 Passar o filtro de área para Projetos:** `Place` ganha `areaFilter?: string`, aplicado uma vez ao entrar.
- [ ] **8.5 Conferir o arraste** no teste de navegador atual, que mede a posição das linhas.
- [ ] **8.6 Rodar `pnpm check` e fazer o commit:** `feat(web): compact areas and list their projects`

## Etapa 9: conflitos

Quando o registro mudou em outro lugar, o formulário continua aberto e mostra o que mudou. Vale para projetos, planos e tarefas. A API já detecta o caso com resposta 409.

**Arquivos**

- Criar em `features/planning/`: `edit-conflict.ts`, `EditConflictNotice.tsx`, `EditConflictNotice.test.tsx`
- Alterar: `useProjects.ts`, `useActionPlans.ts`, `useTasks.ts`, os três formulários, os três `*Dialogs.tsx`
- Teste: `apps/web/test/edit-conflict.test.mjs`, os três `use*.test.ts`, `action-plans-browser.mjs`

**Interfaces**

- Consome: `FormDialog.notice`.
- Produz:

```ts
function changedFields<T extends object>(initial: T, current: T): (keyof T)[];
function mergeOntoLatest<T extends object>(initial: T, mine: T, latest: T): T;
type SaveResult<T> = { kind: "saved" } | { kind: "failed" } | { kind: "gone" }
  | { kind: "conflict"; latest: T };
// save(fields, record) in the three hooks returns Promise<SaveResult<Detail>>
// archive, transition and remove set stale: boolean on 409
```

A comparação é por valor, inclusive em `checklist`. Se os dois lados mudaram o mesmo campo, “Salvar minhas alterações” fica com o da pessoa, e o aviso mostra os dois antes.

- [ ] **9.1 Escrever os testes**

```js
test("only the fields I changed replace the latest values")
  // initial {title:"A", dueDate:null}, mine {title:"B", dueDate:null},
  // latest {title:"A", dueDate:"2027-03"} -> {title:"B", dueDate:"2027-03"}
test("409 on save returns the latest record and reports no generic error")
test("'Salvar minhas alterações' sends the latest version")
test("without changes of mine, only 'Usar a versão atual' is offered")
test("a second 409 shows the newer version instead of looping")
test("a record deleted elsewhere says it no longer exists and offers only 'Fechar'")
test("'Atualizar revisão' appears only after a 409 and refreshes the session count")
```

- [ ] **9.2 Rodar.** Devem falhar.
- [ ] **9.3 Implementar.** Após um 409, o hook busca o registro. Se o salvamento ou a busca der 404, devolve `gone`; se falhar por outro motivo, `failed`, com a mensagem atual.
- [ ] **9.4 Mostrar o aviso** com o título “Este projeto mudou enquanto você editava”, ou “Este plano” e “Esta tarefa”, os campos alterados e as duas ações.
- [ ] **9.5 Aplicar às confirmações** de arquivar, excluir e concluir. Depois de atualizar a revisão, a pessoa confirma de novo.
- [ ] **9.6 Provocar um conflito real** no teste de navegador: alterar o plano por HTTP com o formulário aberto.
- [ ] **9.7 Rodar `pnpm check` e fazer o commit:** `feat(web): keep edits when a record changed elsewhere`

Áreas mantêm o tratamento atual, que já recarrega a lista e explica o motivo.

## Etapa 10: conta e acesso

Conta ganha três abas: Visão geral, Métodos de entrada e Dispositivos conectados. Remover um método e revogar uma sessão passam a pedir confirmação.

**Arquivos**

- Criar em `features/account/`: `AccountTabs.tsx`, `AccountOverview.tsx`, `ReauthenticationDialog.tsx`, `pending-account-action.ts`, `ReauthenticationDialog.test.tsx`
- Criar: `apps/web/src/features/auth/useAuthentication.test.ts`, o arquivo oficial do G em `apps/web/src/assets/`
- Alterar: `AccountMethods.tsx`, `ConnectedDevices.tsx`, `SignInForm.tsx`, `ConfirmEmailPanel.tsx`, `Authentication.tsx`, `useAuthentication.ts`, `Workspace.tsx`, `styles.css`
- Teste: `apps/web/test/pending-account-action.test.mjs`, `browser-smoke.mjs`

**Interfaces produzidas**

```ts
type AccountAction = { kind: "remove-method" | "revoke-session"; targetId: string }
  | { kind: "link-google" | "link-email" };
function savePendingAction(userId: string, action: AccountAction, now: number): void;
function takePendingAction(userId: string, now: number): AccountAction | null;
// useAuthentication gains:
{ reauthentication: AccountAction | null; cancelReauthentication: () => void;
  resumedAction: AccountAction | null; clearResumedAction: () => void }
```

A ação fica em `localStorage` por 15 minutos, com `userId` e sem token, porque o link do e-mail costuma abrir em outra aba. `takePendingAction` apaga o registro ao ler.

- [ ] **10.1 Escrever os testes**

```ts
test("403 REAUTHENTICATION_REQUIRED opens 'Entre novamente para continuar'")
test("LAST_METHOD_REQUIRED never asks for a new sign-in")
test("after signing in, the account opens with the same confirmation, not yet executed")
  // no DELETE sent until the person confirms
test("signing in as another user discards the action")
test("an action older than 15 minutes or malformed is discarded")
test("e-mail is offered only when the account has that method")
test("removing a method and revoking a session send nothing before confirmation")
```

- [ ] **10.2 Rodar.** Devem falhar.
- [ ] **10.3 Implementar as abas** e, até 760 px, a lista empilhada com “Voltar para Conta”. O teste do Google Agenda continua na Visão geral, só no ambiente em que já aparece.
- [ ] **10.4 Implementar as confirmações.** Revogar a sessão atual avisa que será preciso entrar de novo.
- [ ] **10.5 Implementar o novo login** com `/auth/google` e `/auth/email/request`, sem rota nova. Vincular não tem confirmação: a pessoa volta a Métodos de entrada com o foco no botão e clica de novo. Quando outra aba retomar a ação, a janela original se fecha pelo evento `storage`.
- [ ] **10.6 Refazer as telas de acesso:** entrada, link enviado, confirmação, link indisponível e sessão encerrada. O intervalo de reenvio não muda. Os textos do aplicativo passam de “a Cherry” para “o Cherry”, como no protótipo.
- [ ] **10.7 Incluir o G oficial** seguindo as [diretrizes de marca do Google](https://developers.google.com/identity/branding-guidelines), sem carregar nada de terceiros.
- [ ] **10.8 Atualizar o teste de navegador,** que hoje remove e revoga com um clique.
- [ ] **10.9 Rodar `pnpm check` e fazer o commit:** `feat(web): reorganize account and resume actions after sign-in`

## Etapa 11: verificação final

Fecha os estados de tela, a documentação e a conferência com o protótipo.

**Arquivos**

- Criar: `apps/web/src/shared/ui/LoadState.tsx`, `LoadState.test.tsx`
- Alterar: as telas de Projetos, planos, tarefas, Inbox e Áreas; `docs/07-design-system.md`; `docs/technical-debt.md`, se surgir pendência não bloqueante
- Teste: `browser-smoke.mjs`

**Interface produzida**

```ts
function LoadState(props: { loading: boolean; error: string; rows?: number;
  loadingLabel: string; onRetry: () => void }): ReactElement | null;
```

- [ ] **11.1 Testar `LoadState`:** o carregamento anuncia `loadingLabel` uma vez e esconde as linhas de espera dos leitores de tela; o erro usa `role="alert"` e oferece “Tentar novamente”.
- [ ] **11.2 Aplicar às cinco telas,** com os textos de vazio e erro do protótipo.
- [ ] **11.3 Atualizar `docs/07-design-system.md`:** lista como padrão, planos expansíveis, painel de tarefa, captura rápida, opções visíveis, projetos nas áreas, conta em abas, conflitos, novo login, ícones locais e controles de 36 px com mouse.
- [ ] **11.4 Conferir cada tela** em 1440, 1024, 390 e 320 px, com zoom de 200%, só teclado e movimento reduzido, comparando com o protótipo.
- [ ] **11.5 Percorrer o inventário** e confirmar que toda funcionalidade existente continua disponível.
- [ ] **11.6 Rodar `pnpm check` e o teste de navegador** completo.
- [ ] **11.7 Commits:** `feat(web): unify loading and error states` e `docs(design-system): record the planning redesign`

**Parada para sua revisão final,** com capturas de todas as telas. Um celular real e o arraste por toque precisam do seu teste.

## Como a execução funciona

Aprovar este plano autoriza criar a branch, fazer os commits, enviá-la ao GitHub e abrir uma pull request em rascunho. **O merge na `main` depende de uma autorização sua separada,** depois da revisão final.

A pull request é única porque metade da navegação nova com metade da antiga deixaria a `main` incoerente. As três paradas, nas etapas 3, 7 e 11, evitam que você revise tudo só no fim.

| Forma de executar | Como funciona | Custo |
| --- | --- | --- |
| Execução direta (recomendada) | Eu implemento as 11 etapas em sequência, e um revisor independente examina a branch inteira no fim | Menor |
| Agente por etapa | Um agente novo implementa cada etapa, e outro revisa antes da seguinte | Maior, com revisão mais frequente |

Recomendo a execução direta porque quase toda etapa usa componentes da anterior, e suas três paradas já dividem a revisão.
