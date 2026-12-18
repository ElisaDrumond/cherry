# 08 — Development Roadmap

Estado: baseline conceitual · releases sugeridas, sem estimativas ou datas comprometidas.

| Fase | Release | Entregáveis | Gate de saída |
|---|---|---|---|
| 00 Foundation | v0.1 | Repo, ADRs, schema inicial, brand assets, autenticação Google/magic link, CI/CD, POC Google | Build reproduzível; acesso isolado; POC cria evento e verifica disponibilidade |
| 01 Planning | v0.2 | Áreas, projetos, planos, tarefas, Inbox, recorrência, lista/Kanban | Fluxo completo sem Google; recorrência idempotente; testes de domínio e autorização |
| 02 Execution | v0.3 | Agenda, Meu Dia, timeline, disponibilidade, sessões, integração Google | Jornada MVP E2E, conflitos/reconexão tratados, sem duplicação, uso responsivo |
| 03 Insights | v0.4 | Métricas, histórico, revisão semanal/mensal/trimestral | Métricas validadas com dados de teste e intervalos explícitos |
| 04 Intelligence | v0.5 | Geração de planos e sugestões de agenda/replanejamento | Aprovação obrigatória, validação, limites de custo, avaliações de IA |
| 05 Experience | v0.6 | PWA instalável, temas, templates, foco, notas e exportações avançadas | Acessibilidade, regressões e comportamento mobile testados |
| 06 Launch | v1.0 | Landing page, onboarding, faturamento, suporte, operação e compliance | Segurança, recuperação, privacidade, consentimento OAuth e operação revisados |

Segurança, acessibilidade, responsividade, exportação básica e observabilidade essenciais começam no MVP, não são adiadas até Launch. IA não bloqueia o lançamento do MVP. Se agenda anual completa comprometer a entrega, usar timeline anual simples e validar a visão editorial antes de expandir.

## Backlog inicial — Foundation

| ID | Item | Depende de | Evidência |
|---|---|---|---|
| FND-00 | Aprovar e versionar padrões de engenharia | — | Guia e AGENTS.md revisados (#1) |
| FND-01 | Aprovar escopo MVP e ADRs prioritários | FND-00 | Decisões versionadas |
| FND-02 | Configurar repositório, lint, format, TypeScript | FND-01 | CI executa build |
| FND-03 | Inicializar frontend, API e Postgres | FND-02 | Ambiente local documentado |
| FND-04 | Modelar schema, migrations, fixtures | FND-03 | Banco sobe a partir do zero |
| FND-05 | Selecionar provedor; implementar Google, magic link e isolamento | FND-03 | Testes de sessão e cross-user |
| FND-06 | Implementar tokens e shell responsivo | FND-02, FND-11 | UI com navegação e estados |
| FND-07 | POC OAuth e calendário dedicado | FND-03, FND-05 | Conta de teste, create/update/delete, freeBusy |
| FND-08 | Validar sync incremental, erro 410 e idempotência em POC | FND-07 | Evidência de testes e ADR refinado |
| FND-09 | Configurar testes e pipeline | FND-03 | Lint, typecheck, unit, integration, build |
| FND-10 | Revisar ameaças, privacidade e retenção | FND-05, FND-07 | Checklist e riscos registrados |

| FND-11 | Finalizar e versionar identidade visual | FND-01 | SVGs, brand board, contraste e manual (#18) |

## Backlog por épico

Planning ([#12](https://github.com/ElisaDrumond/cherry/issues/12)): PLN-00 (#37) contratos e baseline → PLN-01 (#38) áreas → PLN-02 (#39) projetos/cards/lista → PLN-03 (#40) planos → PLN-04 (#41) tarefas/checklist/ocorrência única → PLN-05 (#42) estados de ocorrência → PLN-06 (#43) geração recorrente → PLN-07 (#44) edição/exceções → PLN-08 (#45) Inbox/filtros/Kanban → PLN-09 (#46) progresso e estimativas agregadas + gate. Sem data comprometida; não considerar entregues antes de validação.

Execution: disponibilidade → sessão e controle de concorrência (refinar blocos de foco agrupando tarefas pequenas, mínimo conceitual 30 min, capacidade e evento único; avaliar modelo antes de alterar contratos) → calendário local e Meu Dia → outbox/worker → OAuth e mapeamento → sincronização bidirecional limitada → recuperação/conflitos → timeline anual e lembretes. Tempo agendado em Execution; tempo realizado exige registro efetivo, a definir nas fases correspondentes.

Insights: eventos históricos de domínio → agregações → interface de revisão → validação de métricas.

Intelligence: identidade verbal Cleo (INT-01 / #19) → adaptador de provedor → schema de propostas → aprovação → geração de plano → agendamento/replanejamento → avaliações e controle de custos.

## Definition of Done

Requisito associado, critérios de aceitação demonstrados, revisão de código, testes relevantes passando, autorização e acessibilidade verificadas, migrations e rollback avaliados, docs atualizados. Nenhuma fase é considerada concluída apenas por existir interface.

## Riscos

OAuth e verificação externa; recorrência/fuso; concorrência de sync; crescimento de escopo; custos de IA; disponibilidade de marca e domínio. Mitigar com POC antecipada, testes de integração, arquitetura modular, limites de MVP e validação de marca antes de comunicação pública.

Padrões de engenharia e critérios de revisão: [Engineering Standards](12-engineering-standards.md). Identidade verbal pode ser aprovada antes da fase 04, sem bloquear o MVP. Nenhuma issue é concluída apenas pela aprovação documental; validar entregáveis correspondentes.
