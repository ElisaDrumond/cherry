# 09 — Testing Strategy

Estado: estratégia proposta. A FND-03 adiciona verificações pequenas com o runner nativo do Node para configuração de porta, health check HTTP e cliente web (respostas válidas, inválidas e falhas). Esses testes não substituem as camadas e gates planejados abaixo; a configuração completa permanece na FND-09. Evidências de execução pertencem ao PR correspondente.

## Camadas

| Tipo | Ferramenta proposta | Alvo |
|---|---|---|
| Unitário | Jest / Vitest | Regras, recorrência, datas, cálculos, componentes |
| Integração | Jest + Supertest + PostgreSQL isolado | API, constraints, transações, autorização, outbox |
| Contrato | Fixtures + validação de schema/OpenAPI | DTOs, respostas Google simuladas, adapters |
| E2E | Playwright | Jornadas principais desktop/mobile |
| POC externa | Google Calendar de teste | OAuth, permissões e comportamento real |
| Acessibilidade | axe + revisão manual | Teclado, leitor de tela, contraste, zoom |
| Resiliência | Fault injection em ambiente de teste | Retry, timeout, falha de worker, desconexão |

Usar relógio controlado e fixtures determinísticas. Não usar contas Google reais de clientes no CI; mockar transporte externo para suíte padrão. Testes externos em staging, consentidos e com limpeza de eventos de teste.

## Matriz de regressão obrigatória

| ID | Cenário | Resultado esperado |
|---|---|---|
| T-01 | Usuário B solicita tarefa de A | 404/negação, sem vazamento |
| T-02 | Criar projeto/plano/tarefa | Relacionamentos válidos e ocorrência única |
| T-03 | Inbox → plano | Identidade e histórico preservados |
| T-04 | Recorrência semanal reprocessada | Sem duplicação |
| T-05 | Mensal no dia 31 em fevereiro | Pula mês conforme política proposta |
| T-06 | Editar série após ocorrências concluídas | Histórico preservado |
| T-07 | Horário DST/fuso e mudança de dia | Instante e data local coerentes |
| T-08 | Agendamento sobreposto | Rejeição/sinalização conforme origem e política |
| T-09 | Duas requisições concorrentes de agendamento | Sem sessões locais sobrepostas |
| T-10 | Sessão termina sem concluir tarefa | Ocorrência continua aberta |
| T-11 | Timeout depois de inserir evento Google | Retry não cria duplicata |
| T-12 | Evento alterado em ambas as origens | Conflito preserva versões |
| T-13 | Evento Google removido | Tarefa preservada; sessão cancelada se sem conflito |
| T-14 | Webhook repetido ou perdido | Reconciliação idempotente; polling recupera |
| T-15 | Sync token inválido (410) | Reconciliação integral sem apagar dados locais |
| T-16 | Token revogado / erro 429 | Reconexão ou retry adequado |
| T-17 | Desconectar e reconectar outra conta | Sem duplicação ou associação incorreta |
| T-18 | Sem ocorrências elegíveis | Progresso “sem atividades” |
| T-19 | Navegação por teclado e mobile | Foco visível, sem perda de conteúdo |
| T-20 | Aprovação IA (fase 04) | Sem escrita antes de aprovar; validação de conflitos |
| T-21 | Exclusão de conta | Dados e jobs conforme política, tokens removidos |

| T-22 | Login Google sem Calendar | Sessão Cherry válida; nenhuma autorização Calendar |
| T-23 | ID token inválido/expirado/issuer ou audience incorreto | Rejeição; nenhum usuário ou sessão criado |
| T-24 | Magic link expirado, repetido ou consumido concorrentemente | Apenas um consumo válido; nenhum token em logs |
| T-25 | Solicitar magic link para conta existente/inexistente | Resposta pública indistinguível; rate limit |
| T-26 | Vincular identidade com e-mail coincidente ou já associado | Sem merge automático; prova e reautenticação exigidas |
| T-27 | Login A, Calendar B, desconectar Calendar | Conta e planejamento preservados; sessão permanece válida |
| T-28 | Revogar sessão ou remover último método | Sessão revogada perde acesso; último método não removido |
| T-29 | Cleo em atraso/sobrecarga/incerteza (fase 04) | Linguagem objetiva, respeitosa, justificativa baseada em dados; nenhuma ação não autorizada |

## Verificações de persistência — FND-04

`pnpm check` mantém lint, formatação, strict typecheck, builds e testes sem dependência de banco. `pnpm test:database` é uma execução separada, com runner nativo do Node e PostgreSQL 18.7 real em container descartável, porta dinâmica no loopback e tmpfs, sem usar volumes ou bancos existentes. O runner aplica as duas migrations em banco vazio, consulta o status, executa a seed duas vezes, verifica `migrate diff --exit-code` e remove seu próprio container no encerramento. Não há `db push`, reset ou pipeline nesta entrega.

Cobertura implementada: relações e consulta via Prisma/NestJS; unicidade de identidade externa e recorrência; Inbox; FKs compostas e rejeição de associações entre proprietários; conclusão de checklist por ocorrência; duração/intervalos e datas nativas; exclusão restritiva; sessões concorrentes, adjacentes e canceladas; unicidade de conexão/mapeamento/cursor; commit e rollback de escrita local + outbox; seed idempotente preservando edições e dados alheios; provider único e fechamento do pool; erros de configuração/conexão sem divulgar a URL. O contrato HTTP do health check permanece separado da persistência.

`migrate diff` verifica apenas os objetos representáveis pelo Prisma. As constraints SQL complementares são versionadas e exercitadas pelos testes reais. Essas verificações não comprovam autenticação, autorização de endpoints, processamento de outbox, sincronização Google ou motores de recorrência/agendamento; os testes de invariantes não implementam esses comportamentos. A FND-05 deverá testar acesso cruzado autenticado e a FND-09 deverá integrar as suites aos gates e ao CI.

## Pipeline e gates

Em PR: lint, typecheck, unitários, integração, build. Em merge/staging: E2E, verificação de migrations, smoke tests. Antes de release: jornadas críticas, acessibilidade manual, revisão de dependências, ensaio de restauração e testes externos Google aplicáveis. Falhas em cenários P0 bloqueiam release. Cobertura quantitativa inicial a definir; priorizar invariantes e caminhos de falha em vez de porcentagem isolada.
