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
| T-05 | Mensal no dia 31 em fevereiro | Pula o mês |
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

### Evidências de autenticação — FND-05

`pnpm test:database` agora usa três migrations em banco vazio e outro banco descartável para aplicar somente as duas da FND-04, semear dados, inserir identidade anterior e aplicar a terceira. Compara snapshots de usuários, identidades e planejamento antes/depois, preserva constraints, verifica status e ausência de drift. Os arquivos de teste são serializados para que a verificação de fechamento do pool observe somente a aplicação sob teste.

`auth-library.test.mjs` verifica consumo único/concorrente e ciphertext sem token em texto puro. `auth-http.test.mjs` sobe Nest HTTP e usa PostgreSQL real; substitui apenas e-mail e HTTP Google/JWKS. O ID token controlado é RSA/RS256 assinado, não um mock do guard ou do verificador. Não envia e-mail real. Configuração e cliente web também têm testes sem banco.

| Critério | Evidência automatizada |
| --- | --- |
| T-22 | Callback Google válido, sessão utilizável, scopes exatamente openid/email/profile, PKCE S256 e URI exata |
| T-23 | Assinatura incorreta, issuer/audience incorretos, expiração e idade do token rejeitados; nenhum principal criado |
| T-24 | GET/prefetch não consome; POST expirado/repetido rejeitado; concorrência admite um consumo |
| T-25 | Mesmo status/corpo para conta existente/inexistente; incrementos e limites por conta/IP sob concorrência |
| T-26 | Coincidência de e-mail não vincula; novo Google/e-mail com prova explícita; identidade alheia não transfere; sessão antiga rejeitada; contas concorrentes sem duplicação |
| T-27 | Login sem GoogleConnection, nenhuma permissão Calendar; integração A/B/desconexão real continua FND-07 |
| T-28 | Sessão revogada/expirada perde acesso; último método rejeitado, inclusive duas remoções concorrentes |

Outros cenários: guard padrão/401, consulta real cross-user com 404, ownerId falso ignorado, sessão nova após login, logout, Origin/CSRF, state forjado/repetido, endpoints internos indisponíveis e configuração inválida. Controles de rate limit são isolados entre cenários de teste; não há bypass de produção.

Login Google com credenciais reais, consentimento, operação HTTPS e entrega SMTP de produção devem ser executados pela mantenedora; não estão cobertos por fronteiras controladas. Não confundir testes de integridade SQL com autorização HTTP.

Validação local desta entrega: `pnpm check` e testes sem banco aprovados (cinco API e dois web); `pnpm test:database` aprovou 30 testes, migration vazia/upgrade/seed/drift. O teste da biblioteca também verifica flags Secure/HttpOnly/SameSite=Lax em origem HTTPS e duração absoluta de 24 horas. O filtro de erros tem teste que confirma a omissão de erro bruto, perfil e tokens dos retornos/logs. Auditoria pnpm sem vulnerabilidades reportadas no lockfile desta execução; isso não garante ausência de falhas futuras.

`test/browser-smoke.mjs` é uma jornada opcional no Chrome headless, com perfil temporário, Vite/API próprios e o mesmo PostgreSQL isolado do runner. E-mail controlado em memória, sem login real Google. Valida solicitação pela interface, confirmação somente após clique, fragmento removido, sessão privada, último método desabilitado, revogação, expiração, logout e largura de 390px sem overflow. Executado com sucesso, sem exceções JavaScript. Não substitui revisão manual completa de acessibilidade ou teste Google externo.

Para repetir no PowerShell, com Chrome disponível:

```powershell
$env:CHERRY_BROWSER_TESTS = '1'
pnpm test:database
Remove-Item Env:CHERRY_BROWSER_TESTS
```

Opcionalmente defina `CHERRY_BROWSER_EXECUTABLE` com o executável Chromium/Chrome. Windows usa o Chrome de Program Files por padrão; Linux usa `google-chrome` no PATH. O modo é exclusivo do runner isolado; não modifica a autenticação da aplicação.

Em PR: lint, typecheck, unitários, integração, build. Em merge/staging: E2E, verificação de migrations, smoke tests. Antes de release: jornadas críticas, acessibilidade manual, revisão de dependências, ensaio de restauração e testes externos Google aplicáveis. Falhas em cenários P0 bloqueiam release. Cobertura quantitativa inicial a definir; priorizar invariantes e caminhos de falha em vez de porcentagem isolada.

## Planejamento de cobertura — PLN-00

Testes a implementar conforme issues, não evidência de execução nesta definição documental:

| Issue | Cenários específicos além da matriz existente |
|---|---|
| PLN-01 | Criar/listar/editar/arquivar/restaurar Area; opção sem cor, lista vazia/paginada, entrada inválida, ownerId forjado, 401/403/404, duas edições concorrentes com uma versão vencedora, upgrade sem alterar projetos vinculados, teclado/mobile e regressão de login/conta |
| PLN-02/03 | Projeto sem área, cor própria/herdada/neutra; arquivada impede nova atribuição e preserva relação existente; datas dia/mês válidas/inválidas, ano bissexto, round-trip sem dia fictício, intervalos impossíveis e avisos de incompatibilidade sem mutação de filhos, PLANNED não inicia por relógio, restauração/reabertura/status explícitos, acesso cruzado e compatibilidade GET existente |
| PLN-04/05 | Tarefa sem prazo/estimativa/prioridade; minutos abaixo de 30 aceitos e zero rejeitado; ocorrência single atômica, estados/checklist independentes, conflito de versão, não efetuar cancelamento silencioso |
| PLN-06/07 | T-04/T-05/T-06/T-07, após aprovação das políticas de recorrência |
| PLN-08/09 | Mover Inbox sem perder dados, filtros e UI acessível; somas conhecidas, contagem sem estimativa, restante, elegibilidade temporal, recorrência com intervalo, DONE/canceladas, sem duplicação por checklist/sessão, sem inferência de tempo realizado |

Os testes de banco existentes são baseline de integridade, não prova de novos endpoints. CI/CodeQL permanecem intactos; atualizações de documentação não equivalem a testes de novas funcionalidades. Validar com runner atual antes de adicionar dependências ou ferramentas.

### Fundação backend de planos — PLN-03

`action-plan-contract.test.mjs` cobre os contratos: campos desconhecidos/proprietário/projeto/posição forjados, limites de texto, estados explícitos, datas civis e períodos inválidos, PATCH parcial e cursores vinculados ao projeto/filtro. Reutiliza os validadores de Planning; não depende de banco.

`action-plan-persistence.test.mjs` usa PostgreSQL real para precisão DAY/MONTH, constraints de pareamento/âncora, FKs compostas e história restritiva. O runner comprova a evolução de um plano legado com prazo exato e sem início, preservando colunas/versões anteriores. Migrations aplicadas em banco vazio, seed repetido e drift permanecem no gate.

`action-plans-http.test.mjs` sobe NestJS, autentica duas contas pelo fluxo real de e-mail com envio controlado e usa persistência real. Exercita 401/403/404, DTO sem ownerId, vínculos, paginação, conflitos de versão, ordenação/empates/normalização/restauração, bloqueio de todas as mutações sob projeto arquivado, confirmação de impacto sem alterar tarefas/ocorrências/sessões e disputas de criação/edição/ordenação com arquivamento/exclusão do projeto. Um trigger temporário no banco isolado força falha intermediária e demonstra rollback de todas as posições e versões; é removido no finally. Não há bypass de autenticação ou mock de banco/guard.

Validação desta etapa: 25 testes API e 49 testes de integração PostgreSQL/HTTP aprovados. T-02 coberto na relação projeto→plano; criação de tarefas/ocorrências pertence à PLN-04. T-19, interface de planos e DTO consumidor de avisos ficam para a próxima etapa da PLN-03. Nenhuma cobertura visual dos débitos TD-001/TD-002 ou integração externa TD-003 é reivindicada.

### Testes de hooks React — 26/12/2026

Vitest 5.1.2, @testing-library/react 16.3.3, @testing-library/dom 10.4.2 e jsdom 31.0.1 foram adicionados como dependências de desenvolvimento somente em `apps/web`, para testar hooks que o runner nativo não carrega (imports resolvidos pelo bundler e DOM). `pnpm test:web` executa primeiro os testes `node:test` de `apps/web/test` e depois `vitest run --dir src`. Não há configuração ou job novo no CI: `pnpm check` já executa o script.

Validação em cópia isolada, com Node 24.24.0 e pnpm 10.34.10: peers sem conflito sob `strictPeerDependencies`, instalação com lockfile congelado, `pnpm audit --audit-level high` sem vulnerabilidades conhecidas, nenhum script de instalação novo e licenças MIT dos pacotes diretos e permissivas nas transitivas. Como `better-auth` declara Vitest como peer opcional, o override `better-auth>vitest: "-"` em `pnpm-workspace.yaml` impede que Vitest e jsdom entrem na árvore de produção da API. Consequência: o subpath `better-auth/test`, não usado pelo projeto, fica indisponível na API. Reavaliar o override ao atualizar `better-auth`.

`useActionPlans.test.ts` cobre a diferença entre alteração não confirmada e atualização posterior com falha: o sucesso é preservado sem repetir a escrita, a pessoa é avisada e os dados do projeto são recarregados; 401 encerra a sessão. O smoke repete o cenário no Chrome, inclusive a recuperação por "Tentar novamente" e a existência de um único plano no banco.

### Tarefas, checklist e ocorrência única — PLN-04

`task-contract.test.mjs` cobre campos, limites, dia exato, checklist, cursores e a recusa de proprietário, mudança de plano, recorrência e estado. `tasks-http.test.mjs` usa NestJS, autenticação e PostgreSQL reais: T-01 (401/403/404 cruzado em leitura, escrita, plano e item de checklist), T-02 (tarefa, ocorrência `single` e checklist criadas juntas, com rollback comprovado por falha controlada), identidade preservada, prazo de ocorrência aberta e concluída, edição concorrente, histórico do checklist, revisão de sessões, pais arquivados, exclusão do projeto e paginação.

Na web, `tasks-api.test.mjs` valida o cliente e `useTasks.test.ts` cobre avisos, trava de envio duplo, motivos de erro, 401, saída da tela durante a gravação e resposta atrasada. `tasks-browser.mjs` percorre no Chrome a tela do plano, criação com todos os campos, reordenação do checklist, conflito, arquivamento com sessão futura, restauração por teclado e Inbox, com verificação de rolagem lateral em 390px e 320px (T-19).

### Estados e checklist por ocorrência — PLN-05

`occurrence-contract.test.mjs` cobre a tabela de transições, os campos aceitos e o cursor vinculado aos filtros. `occurrences-http.test.mjs` usa NestJS, autenticação e PostgreSQL reais: as 16 combinações de estado, ciclo concluir/reabrir/concluir com datas preservadas no histórico, rollback do estado quando o histórico falha, 401/403/404, disputa entre transições, revisão de sessões futuras sem alterá-las, T-10, independência entre arquivamento e cancelamento, pais arquivados, exclusão do projeto e paginação filtrada. A marcação do checklist é testada em duas ocorrências da mesma tarefa, com checklist completo sem conclusão, bloqueio após conclusão ou cancelamento, item alheio e disputa entre marcações. O upgrade de `run.mjs` inclui uma ocorrência já concluída e comprova que a migration a preserva sem criar transições.

Na web, `tasks-api.test.mjs` valida também o cliente de ocorrências e `useTasks.test.ts` cobre avisos por estado, envio do impacto revisado, marcação sem recarregar a lista, filtro de estado e mensagens de recusa. `tasks-browser.mjs` percorre no Chrome a marcação por teclado sem conclusão automática, início, conclusão com sessão futura, filtro, reabertura e cancelamento confirmado na Inbox, com verificação de rolagem lateral em 320px (T-19).

### Tarefas recorrentes — PLN-06

`recurrence.test.mjs`, na API, usa datas fixas: intervalos, semana civil, mês pulado (T-05), ano bissexto, término, horizonte, recuperação em etapas sem lacuna ou repetição, campos recusados e “hoje” em fusos diferentes e nas mudanças de horário de Nova York (T-07). `recurrence-http.test.mjs` usa NestJS, autenticação e PostgreSQL reais: criação atômica com rollback, reprocessamento e oito leituras simultâneas sem duplicação (T-04), término dentro do horizonte, ausência de 600 dias, uma linha por série com todas as datas acessíveis, sessão em data futura, checklist e estado independentes, acesso cruzado e restauração de tarefa, plano e projeto sem datas do período arquivado.

Na web, `recurrence.test.mjs` cobre o rascunho e o resumo da regra, e `RecurringTasks.test.tsx` cobre o avanço da linha com foco, a navegação entre datas, o filtro de concluídas, o cancelamento de uma data, a criação no fuso do dispositivo e a edição. `recurrence-browser.mjs` percorre no Chrome criação, conclusão, checklist, cancelamento e filtro, com verificação de rolagem lateral em 320px (T-19).
