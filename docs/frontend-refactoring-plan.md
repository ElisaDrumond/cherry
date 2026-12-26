# Frontend do Cherry: estabilização, auditoria visual e refatoração (revisão 2)

> **Autorização:** a mantenedora aprovou este plano em 26/12/2026 e liberou **somente a Fase 1**. Cada fase seguinte exige uma nova aprovação explícita.
> **Execução:** superpowers:executing-plans, na própria sessão, tarefa por tarefa.

## Contexto

O diagnóstico encontrou gates quebrados na branch `feat/planning-action-plans`, um erro falso após salvar planos e mecânicas triplicadas em Áreas, Projetos e Planos. A mantenedora pediu um plano em fases que preserve o visual e condicione qualquer padronização a uma auditoria do design system.

**Resultado esperado:** CI verde, hooks protegidos por testes, duplicação reduzida e propostas visuais prontas para decisão.

## Regras globais

- **Fonte de verdade:** requisitos aprovados e contratos documentados (PRD, domínio, API, ADRs, design system). Quando teste e UI divergirem, consultar o documento primeiro. Se ele for omisso ou conflitante, parar e perguntar.
- **Visual:** Áreas não muda. Projetos e Planos mantêm o layout atual. Classes, ícones e regras CSS ficam intactos; em `styles.css`, só a formatação do Prettier.
- **Comportamento:** só mudam os pontos descritos neste plano.
- Não enfraquecer lint, testes ou CI.
- Commits atômicos em inglês (Conventional Commits). Push e PR somente com autorização.
- **Parada obrigatória ao fim de cada fase:** relatar arquivos, commits, testes executados, riscos e pendências, e aguardar.

## Fase 1: Estabilização

### Tarefa 1.0. Estado da branch e persistência do plano
- Rodar `git fetch`, `git status`, `git stash list` e comparar com `origin`. Referência desta revisão: `a41a24c`, árvore limpa e sincronizada.
- Se houver alterações locais ou divergência, **não** usar stash, reset, checkout ou formatação sobre elas: parar e relatar. Em cada commit, adicionar arquivos pelo nome.
- Criar `docs/frontend-refactoring-plan.md` com este plano, em português e sem numeração, como `docs/technical-debt.md`, e incluí-lo no índice do README.
- Commit: `docs(planning): record frontend refactoring plan`.

### Tarefa 1.1. Lint e formatação
- `ActionPlansList.tsx`: trocar a prop `focusTarget` por `requestFocus: (id: string) => void`; o ref continua em `ActionPlansSection.tsx`.
- Formatar os 15 arquivos acusados. Comparar o CSS compilado antes e depois, com saída no scratchpad: deve ser idêntico.
- Commits: `fix(planning): request plan focus through a callback` e `style(planning): apply repository formatting`.

### Tarefa 1.2. Exclusão de planos: alinhar contrato e testes
O contrato PLN-03 diz que não há exclusão física, mas API e UI já a oferecem. **A mantenedora aprovou a exclusão nesta revisão.** A regra a registrar é a já implementada:
- `DELETE /plans/:id?version=N` retorna 200 `{deleted:true}`;
- 400 para versão inválida e 404 para plano ausente ou alheio;
- 409 para versão obsoleta, projeto arquivado ou plano com tarefas vinculadas;
- exige confirmação na interface; planos com tarefas só podem ser arquivados.

Passos:
- Atualizar `docs/05-api-specification.md`, `docs/02-product-requirements.md`, `docs/04-domain-model.md` e acrescentar um aditivo datado ao `docs/adr/014-planning-contracts.md`.
- Adicionar a `action-plans-http.test.mjs` um caso para cada resposta acima, incluindo a preservação de plano e tarefas no 409.
- Adicionar a `action-plans-api.test.mjs` o envio da versão e a rejeição de resposta sem `deleted: true`.
- Em `action-plans-browser.mjs`, passar a exigir "Excluir" no menu e cobrir cancelamento, exclusão confirmada e recusa com tarefas vinculadas.
- Commit: `test(planning): document and cover confirmed plan deletion`.

### Tarefa 1.3. Demais divergências do smoke

| Divergência | Fonte documentada | Tratamento |
|---|---|---|
| Ícone altera o texto do botão de navegação | O design system pede ícones com rótulos acessíveis; o rótulo continua "Projetos" | Teste compara o nome acessível, ignorando `aria-hidden="true"` |
| "Voltar a projetos" virou "← Projetos" | Nenhum documento fixa o texto | Teste localiza `.cherry-project-back`; o texto entra na auditoria |

- Glifos Unicode no lugar de Lucide são divergência real, mas visual: registrar para a Fase 2.
- Novas divergências seguem a regra da fonte de verdade. Defeito real da UI: parar e relatar.
- Commit: `test(web): align browser smoke with documented navigation`.

### Tarefa 1.4. Validação das dependências de teste (antes de adicionar)
**Motivo:** o runner do Node não executa os hooks com os imports atuais, e `docs/09-testing-strategy.md` já propõe Vitest.

Consulta preliminar ao registro, ainda sem instalação:

| Pacote (dev, só em `apps/web`) | Candidata | Compatibilidade declarada |
|---|---|---|
| `vitest` | 5.1.2 | Node 24, Vite 8 |
| `@testing-library/react` | 16.3.3 | React 19 |
| `@testing-library/dom` | 10.4.2 | Peer obrigatório do anterior |
| `jsdom` | 31.0.1 | Node ≥ 24.15; a 31.3.0 é recente demais |

Todas usam licença MIT. Em uma cópia isolada no scratchpad, verificar:
- instalação com Node 24.24.0 e pnpm 10.34.10, sem conflitos sob `strictPeerDependencies`;
- `pnpm audit --audit-level high` limpo e ausência de scripts de instalação não previstos;
- diff do lockfile limitado aos pacotes novos e suas transitivas, sem alterar versões de produção;
- `pnpm install --frozen-lockfile` e `pnpm check` completos, como no CI, comparando a duração;
- os 21 testes `node:test` preservados. Script: `node --test test/*.test.mjs && vitest run`.

**Critério:** qualquer falha interrompe a tarefa e volta para decisão. Se tudo passar, registrar o resultado em `docs/09-testing-strategy.md` e corrigir a frase do README sobre não haver dependências de teste.

Commit: `test(web): add hook testing environment`, com um teste mínimo que prove a integração.

### Tarefa 1.5. Erro falso após salvar um plano
Regra: **mutação confirmada continua sendo sucesso, e a tela nunca fica desatualizada em silêncio.**

Testes primeiro, em `useActionPlans.test.ts`, com a mutação aceita e a atualização posterior falhando:
- `save` retorna `true`, há uma única criação e `error` fica vazio;
- o aviso é "Plano criado, mas não foi possível atualizar a tela. Recarregando os dados do projeto." (mesmo padrão para as outras ações);
- `onProjectStale` é chamado uma vez;
- um 401 nessa etapa chama `onSessionEnded`;
- falha na verificação anterior ou na própria mutação ainda retorna `false` com erro.

Implementação:
- `useActionPlans` recebe `onProjectStale: () => void`, ligado por `ProjectDetailView` a `state.reload`.
- A recarga descarta o detalhe antigo. Se também falhar, aparece o bloco existente "Não foi possível carregar este projeto." com "Tentar novamente".
- Efeito aceito, somente nesse caso de falha: a seção de planos é remontada e volta ao filtro inicial.
- No smoke, simular a falha e a recuperação e conferir no banco que só há um plano.

Commit: `fix(planning): surface stale data after confirmed plan changes`.

**Gate:** `pnpm check` e, no PowerShell, `$env:CHERRY_BROWSER_TESTS='1'; pnpm test:database` (exige Docker e Chrome).

### ⛔ Parada 1
Revisão da Fase 1, decisão sobre push e autorização, ou não, da Fase 2.

## Fase 2: Auditoria do design system

Sem alterar código ou interface. **Entrega:** `docs/design-system-audit.md`, versionado e ligado a partir do README e do design system.

Comparar documentação, `docs/brand/`, `styles.css` e telas reais em 1200px e 390px:
1. Tipografia e hierarquia visual.
2. Paleta, cores fixas fora dos tokens e contraste AA.
3. Bordas e espaçamentos.
4. Componentes compartilhados, comparados ao catálogo documentado.
5. Indicadores de status: formato, cor e vocabulário.
6. Padrões de interação: menus, modais, reordenação, foco, vazio, carregamento e erro.
7. Documentação x implementação: Lucide x Unicode, "Gerenciar áreas", texto de voltar e Cards/Lista.

Cada item traz evidência, impacto e propostas com recomendação, marcadas como "Proposta". O `07-design-system.md` não muda de regra sem aprovação.

Commit: `docs(design): add design system audit`.

### ⛔ Parada 2
Decisão sobre cada proposta e autorização, ou não, da Fase 3. Aprovar uma proposta não autoriza implementá-la.

## Fase 3: Proteção antes da refatoração

Testes de caracterização, sem alterar produção:
- **`useAreas`, `useProjects`, `useActionPlans`:** mutação simultânea, 400, 401, 404, 409 e erro genérico com as mensagens de cada um, resposta antiga descartada, paginação, `moveAdjacent` entre páginas e saída da tela durante a operação (ver TD-006).
- **Datas:** fixar as diferenças atuais. O leitor de Projetos aceita `2027-13`; o de Planos rejeita. O formulário de Projetos impede novo início no passado; o de Planos permite.
- **Menus:** setas, Home/End, Escape com retorno do foco e clique externo.

Commit: `test(planning): characterize planning hooks, dates and menus`.

### ⛔ Parada 3
Revisão da cobertura e autorização, ou não, da Fase 4.

## Fase 4: Refatoração estrutural

Em branch curta própria. Um commit por tarefa, sem editar as expectativas da Fase 3.

| Tarefa | Mudança | Interface |
|---|---|---|
| 4.1 Vocabulário comum | Criar `features/planning/planning-contract.ts` com status, rótulos e guards **equivalentes**. Mover `civil-calendar.ts` e `formatProjectDate` para `features/planning/`. **Os validadores de data continuam separados, um por módulo, sem mudar o que aceitam.** | `isPeriodOrdered(start, due): boolean`, pois a regra já é idêntica nos dois formulários |
| 4.2 Menu único | `PlanningActionsMenu` atende Áreas; remover `AreaActionsMenu.tsx`. IDs e rótulos mantidos. | `record: { id: string; label: string; archived: boolean }` |
| 4.3 Reordenação | Criar `useReorder.ts` para o arraste. Teclado e foco seguem em cada tela. | `useReorder({ items, rowAttribute, disabled, onMove(source, target, placement) })` |
| 4.4 Mecânica dos hooks | Criar `usePlanningMutation.ts` e `useCursorPages.ts`. Mensagens e regras seguem em cada módulo. | `run(action, { notice, onError }): Promise<boolean>` |
| 4.5 Shell | Mover `Workspace` para `app/Workspace.tsx`. | `Authentication` recebe `renderWorkspace(auth)` de `App` |
| 4.6 Limpeza | Remover a prop sem uso `onManageAreas`, se a auditoria confirmar que o botão não volta. | Nenhuma |

Atualizar `docs/03-software-architecture.md` com a estrutura resultante. Não criar CRUD genérico, biblioteca de estado ou roteador.

**Garantia visual:** `git diff` vazio em `styles.css` e capturas antes/depois em 1200px e 390px de listas, detalhe, menus e modais. Qualquer diferença bloqueia a tarefa.

### ⛔ Parada 4
Revisão final e decisão sobre a Fase 5.

## Fase 5: Itens sem autorização

Cada um exige aprovação específica e, se aprovado, plano próprio:
- padronização visual e consolidação do CSS;
- Cards/Lista e agrupamento por status entre páginas;
- unificação da validação de datas;
- preservar filtro e página dos planos ao editar o projeto;
- reduzir recargas de áreas e adotar URLs por tela.

### ⛔ Parada 5
Cada item entregue termina com revisão própria antes do seguinte.
