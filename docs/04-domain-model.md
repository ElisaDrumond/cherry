# 04 — Domain Model

Estado: modelo lógico refinado na PLN-00; schema físico inicial da FND-04 evoluído até a fundação backend da PLN-03, com limites e diferenças registrados abaixo. Tarefas com ocorrência única e checklist são gerenciadas desde a PLN-04, sem mudança de schema; a PLN-05 acrescenta o histórico de transições de ocorrência; a PLN-06 gera tarefas recorrentes; os próximos módulos de Planning permanecem pendentes. Nomenclatura de código em inglês.

## Modelo lógico

```mermaid
erDiagram
  USER ||--o{ AUTH_IDENTITY : authenticates
  USER ||--o{ AUTH_SESSION : opens
  USER ||--o{ AREA : owns
  USER ||--o{ PROJECT : owns
  AREA o|--o{ PROJECT : groups
  PROJECT ||--o{ ACTION_PLAN : contains
  USER ||--o{ TASK : owns
  ACTION_PLAN o|--o{ TASK : organizes
  TASK ||--o{ CHECKLIST_ITEM : contains
  TASK ||--o| RECURRENCE_RULE : repeats
  TASK ||--o{ TASK_OCCURRENCE : generates
  TASK_OCCURRENCE ||--o{ SESSION : reserves
  TASK_OCCURRENCE ||--o{ OCCURRENCE_TRANSITION : records
  USER ||--o{ AVAILABILITY_RULE : configures
  USER ||--o| GOOGLE_CONNECTION : authorizes
  GOOGLE_CONNECTION ||--o{ EVENT_MAPPING : maps
  SESSION ||--o{ EVENT_MAPPING : links
```

Todas as entidades pertencentes à conta têm ownerId ou relação obrigatória verificável; FKs e restrições impedem associações cruzadas. UUIDs, `createdAt`, `updatedAt` e `version` para recursos editáveis. Datas sem hora são armazenadas como date; horários como timestamptz, com timezone IANA preservado.

| Entidade | Campos principais |
|---|---|
| User | id, email, timezone, locale |
| AuthIdentity | id, userId, provider, issuer, subject, verifiedEmail?, linkedAt |
| AuthSession | id, userId, expiresAt, revokedAt? (representação lógica, pode ser gerenciada pelo provedor) |
| Area | id, ownerId, name, color?, position, archivedAt? |
| Project | id, ownerId, areaId?, title, objective?, description?, color?, início/término previstos (opcionais, com precisão), priority?, status |
| ActionPlan | id, ownerId, projectId, title, description?, início/término previstos (opcionais, com precisão), position, status |
| Task | id, ownerId, actionPlanId?, title, notes?, estimateMinutes?, dueDate?, priority, archivedAt? |
| ChecklistItem | id, taskId, label, position |
| RecurrenceRule | id, taskId, frequency, interval, weekdays?, monthDay?, startDate, endDate?, timezone, ruleVersion, generatedThrough?, pausedOn? |
| TaskOccurrence | id, taskId, recurrenceKey, plannedDate?, dueDate?, status, completedAt?, checklistState, version |
| OccurrenceTransition | id, ownerId, occurrenceId, fromStatus, toStatus, occurredAt |
| Session | id, occurrenceId, startAt, endAt, timezone, status, syncStatus, version |
| AvailabilityRule | id, ownerId, weekday, startLocal, endLocal, timezone |
| GoogleConnection | id, ownerId, externalAccountId, encryptedCredentials, calendarId, status |
| EventMapping | id, connectionId, sessionId, externalEventId, etag?, lastCommonVersion?, status |
| SyncCursor | connectionId, calendarId, nextSyncToken?, updatedAt |
| OutboxEvent | id, ownerId, type, aggregateId, version, attempts, nextAttemptAt, status |

Cardinalidade Session→EventMapping permite histórico de conexões; apenas um mapeamento ativo por sessão na conexão ativa. Chave única externa `(connectionId, calendarId, externalEventId)` (calendarId mantido no mapping ou escopo equivalente). Uma conexão Calendar ativa por usuário no MVP; não limita as identidades de login.

## Estados

- Projeto/plano: `PLANNED`, `ACTIVE`, `PAUSED`, `COMPLETED`, `ARCHIVED`, no enum físico compartilhado da PLN-02. Transição explícita pelo usuário, inclusive início, pausa, reabertura e restauração; datas ou progresso sozinho não alteram estado. Arquivar não exclui. Excluir plano é ação explícita e distinta, permitida somente sem tarefas vinculadas, inclusive para planos arquivados. Restaurar seleciona um estado não arquivado explicitamente; não guardar estado anterior duplicado sem necessidade. Transições não mudam filhos automaticamente; impactos sobre sessões futuras exigem revisão e confirmação. Novas criações podem selecionar PLANNED ou ACTIVE (ACTIVE por padrão, preservando baseline); restante por transição explícita.
- Área: ativa quando `archivedAt` é nulo, arquivada quando preenchido; restauração limpa o campo. Projetos previamente vinculados mantêm a relação e sua cor herdada; não aceitar novas atribuições para área arquivada. Projeto ativo pode continuar sem área. Exclusão definitiva de área permitida por ação explícita somente quando não há projetos vinculados; caso contrário arquivar, preservando todos os vínculos.
- Ocorrência: `TODO`, `IN_PROGRESS`, `DONE`, `CANCELLED`. Atrasada é condição derivada, não estado armazenado.
- Sessão: `SCHEDULED`, `CANCELLED`. Passagem do tempo não conclui nem comprova trabalho.
- Sync: `LOCAL_ONLY`, `PENDING`, `SYNCED`, `FAILED`, `CONFLICT`. Estado independente do estado da sessão.

Reabrir `DONE` remove `completedAt` atual, preservando histórico de transição. Cancelar tarefa/ocorrência exige revisão de sessões futuras; não apagar sessões históricas.

## Períodos previstos e estimativas — PLN-00

Início/término de projetos e planos são fronteiras opcionais de planejamento civil (`DAY` ou `MONTH` na primeira entrega), não instantes ou reservas. Usar as datas existentes como âncoras de calendário, acrescidas de precisão explícita por fronteira: dia exato mantém data, mês usa âncora canônica no primeiro dia somente internamente, com precisão MONTH. Interpretar mensal como intervalo de primeiro a último dia; não retornar nem exibir a âncora como data escolhida. Data e precisão são ambas nulas ou ambas preenchidas; datas legadas não nulas migram como DAY. Duas fronteiras podem representar um período (inclusive vários meses), e dias exatos podem delimitar uma quinzena. A precisão de mês não se aplica automaticamente a prazo de tarefa ou data de ocorrência, que continuam dias civis. Sem dependência do fuso para converter uma data civil em instante.

Aceitar intervalo quando há pelo menos um início possível não posterior ao término possível. Rejeitar início definitivamente posterior ao fim, inclusive mês anterior invertido; comparações pai/filho com limites certamente incompatíveis emitem avisos, sem mudar dados de outros níveis. Se uma fronteira mensal se sobrepõe a outra, mostrar incerteza, não afirmar desvio exato. Prazo ausente não gera aviso inventado. A UI exibe a precisão registrada. Ver [ADR-014](adr/014-planning-contracts.md).

Cor própria opcional do projeto, sem cópia da cor de área; efetiva = própria, senão da área vinculada (inclusive arquivada), senão marcador neutro de UI. Prioridade opcional de projeto e tarefa (`LOW`, `MEDIUM`, `HIGH`, ou null); não herdar prioridade de pai. Estimativa opcional em minutos inteiros positivos (inclusive 1–29), sem mínimo de sessão aplicado à tarefa.

## Recorrências

MVP: frequência diária, semanal por dias da semana e mensal por dia do mês. Intervalo inteiro positivo, término opcional. Dia 29–31 inexistente em determinado mês: o mês é pulado, com aviso no formulário (PLN-06). Recorrência é calculada em data local da regra; sessão é independente e pode ser movida para outro dia.

Gerar ocorrências em horizonte móvel de 90 dias, com índice único `(taskId, recurrenceKey)`. Chave não recorrente `single`; recorrente por data local para regras com no máximo uma ocorrência/dia. Ocorrências únicas são criadas junto à tarefa. Ao editar série, oferecer “apenas esta” e “esta e futuras”; preservar histórico, exceções e sessões já agendadas até decisão explícita sobre impactos. Nunca gerar tarefas infinitas antecipadamente.

Regras implementadas na PLN-06:

- O cálculo usa somente datas civis; “hoje” é o dia no fuso IANA gravado na regra. O fuso vem do dispositivo na criação e não acompanha viagem, outro dispositivo ou o fuso da conta.
- Semanas com intervalo contam a partir da segunda-feira da semana de início; meses, a partir do mês de início. Mês pulado não desloca a contagem.
- O horizonte cobre 90 dias e sempre inclui a próxima data depois de hoje, mesmo que mais distante, sem ultrapassar o término, que é inclusivo.
- `plannedDate` e `dueDate` da ocorrência recorrente são iguais. A tarefa recorrente não tem prazo próprio.
- `generatedThrough` guarda o último dia coberto. Uma ausência longa é recuperada em etapas limitadas, da data mais antiga para a mais nova, e a leitura seguinte continua de onde parou.
- `pausedOn` guarda o dia em que a tarefa, o plano ou o projeto foi arquivado. Enquanto houver um nível arquivado, nada é gerado. Ao restaurar, a série continua de hoje: datas já criadas dentro do período arquivado são removidas somente se nunca foram usadas (sem mudança de estado, marcação, histórico ou sessão).
- Toda ocorrência tem identidade própria. A lista resumida é apenas uma forma de apresentação; uma sessão futura referencia qualquer ocorrência pelo `id`.

## Invariantes

- Projeto obrigatório para plano; plano opcional apenas para tarefa na Inbox.
- Duração estimada, quando informada, > 0; sessão exige `endAt > startAt`.
- Uma ocorrência pode ter várias sessões (divisão de trabalho), sem interseção entre sessões ativas do usuário, salvo política futura explícita.
- Prazo e horário reservado são conceitos distintos. Agendar após prazo gera aviso.
- Mover sessão não muda prazo ou regra automaticamente.
- Deletar evento Google desvincula/cancela sessão conforme política de sync, não exclui tarefa.
- Subtarefas têm estado por ocorrência; concluir todas não conclui automaticamente a tarefa sem regra futura.

## Progresso

Por intervalo de relatório: `done / eligible`, em que elegíveis são ocorrências previstas ou com prazo no intervalo, sem canceladas; ocorrências únicas sem data são listadas separadamente. Deduplicar ocorrência mesmo se houver várias sessões. Sem elegíveis: mostrar “sem atividades”, não 100%. Na visão de projeto, destacar intervalo usado (ex.: mês atual) e manter conclusão estratégica explícita, pois séries sem fim não têm percentual global definitivo.

Estimativas de trabalho (Planning): somar `Task.estimateMinutes` uma vez por ocorrência elegível não cancelada, sem duplicar por checklist ou sessão. Total estimado inclui DONE; restante inclui TODO e IN_PROGRESS. Contabilizar e expor número de ocorrências sem estimativa no total e no restante; soma parcial conhecida não representa duração total se houver desconhecidas. Para relatório por datas, usar o mesmo intervalo de elegibilidade de progresso, distinguindo ocorrências únicas sem data em subtotal próprio; para visão geral sem recorrência, a soma inclui as ocorrências únicas sem data, explícitas. Se houver recorrência, exigir intervalo explícito; não estimar ocorrências fora do horizonte materializado sem regra/resultado comprovados. Ocorrências arquivadas/históricas não são apagadas; filtros e intervalo ficam visíveis. A estimativa é a atual da tarefa, não um registro histórico de tempo realizado. Não persistir agregados duplicados; definir DTO final na PLN-09.

Tempo agendado (Execution) = duração das sessões não canceladas no intervalo, recortadas aos limites; não confundir com estimado. Tempo realizado exige registro explícito futuro; não inferir pela passagem do tempo. Blocos de foco com várias tarefas são direção aprovada para Execution: hoje cada Session referencia uma única ocorrência; avaliar associação/capacidade/mapeamento de evento único e restrição de não sobreposição naquela fase. Não alterar a relação durante Planning.

## Invariantes de identidade

- `User.id` é estável. `AuthIdentity` é única por `(issuer, subject)`; Google usa `sub` validado, não o e-mail. Para magic link, usar o identificador estável do provedor ou identidade interna vinculada a endereço verificado.
- Nunca mesclar automaticamente contas apenas por igualdade de e-mail; colisão exige prova de controle da conta existente e vinculação explícita. Operação transacional com restrição única; não transferir uma identidade já vinculada a outro usuário.
- Não remover o último método de acesso. Vinculação/desvinculação e exclusão exigem autenticação recente; revogar sessões conforme política.
- `GoogleConnection` é independente de `AuthIdentity`; desconectar Calendar não exclui usuário, tarefas ou sessão Cherry. Uma conta Google de integração pode diferir da de login.
- `AuthSession` é modelo lógico; persistência e tokens de magic link podem ser gerenciados pelo provedor escolhido. Não persistir tokens em claro.

## Modelo físico inicial — FND-04

```mermaid
erDiagram
  User ||--o{ AuthIdentity : identifies
  User ||--o{ Area : owns
  User ||--o{ Project : owns
  Area o|--o{ Project : groups
  Project ||--o{ ActionPlan : contains
  ActionPlan o|--o{ Task : organizes
  User ||--o{ Task : owns
  Task ||--o{ ChecklistItem : contains
  Task ||--o| RecurrenceRule : repeats
  Task ||--o{ TaskOccurrence : generates
  TaskOccurrence ||--o{ ChecklistItemState : records
  TaskOccurrence ||--o{ OccurrenceTransition : logs
  ChecklistItem ||--o{ ChecklistItemState : tracks
  TaskOccurrence ||--o{ Session : schedules
  User ||--o{ AvailabilityRule : configures
  User ||--o{ GoogleConnection : selects
  GoogleConnection ||--o{ EventMapping : maps
  Session ||--o{ EventMapping : links
  GoogleConnection ||--o| SyncCursor : resumes
  User ||--o{ OutboxEvent : owns
```

A fonte canônica dos modelos é `apps/api/prisma/schema.prisma`; o histórico em `apps/api/prisma/migrations` inclui o SQL complementar que o Prisma não representa. Não há outro schema, ORM no frontend ou comportamento de domínio implementado nesta etapa.

- A FND-04 persistiu as entidades da tabela lógica exceto `AuthSession`. A FND-05 delega essa sessão ao Better Auth com AuthStore cifrado, conforme a seção ao final; não existe tabela de senhas própria ou AuthSession duplicada.
- `ChecklistItemState` normaliza `TaskOccurrence.checklistState`: uma linha por ocorrência/item, com `isDone` e FKs compostas por proprietário, tarefa e ocorrência/item. Isso impede associar um item de outra tarefa ou conta e permite conclusões distintas em ocorrências diferentes.
- `OccurrenceTransition` (PLN-05) guarda cada mudança de estado confirmada: estado anterior, novo estado e instante. É somente de inserção na aplicação, com FK composta `Restrict` e check que impede origem igual ao destino. A migration não cria transições para ocorrências anteriores: a ausência de linhas significa histórico não registrado, e `completedAt` existente é mantido.
- UUIDs são gerados pelo PostgreSQL (`gen_random_uuid()`). Datas civis usam `DATE`, instantes `TIMESTAMPTZ(3)` e horários locais de disponibilidade `TIME(0)`, sempre com timezone armazenado separadamente. A futura camada de aplicação deve validar identificadores IANA e interpretar horários civis explicitamente. O banco não resolve políticas de DST, séries ou janelas que cruzam a meia-noite.
- `createdAt` e `updatedAt` têm valor inicial no banco. `@updatedAt` é mantido pelo Prisma; SQL externo deve atualizar esse campo explicitamente. `version` positiva é armazenada nos recursos editáveis, mas sua comparação e incremento atômicos pertencem aos futuros casos de uso; não há controle otimista automático nesta entrega.
- FKs `Restrict` em exclusão e atualização preservam associações e histórico; nenhum filho é apagado em cascata. Arquivamento/cancelamento usam os campos e estados documentados. Exclusão de conta e retenção exigirão operação explícita, ordenada e transacional após aprovação da política; não confundir `Restrict` com exclusão de conta já implementada.
- E-mail é contato, sem chave única para identidade externa ou vínculo automático. A identidade externa é única por `(issuer, subject)`. Na Foundation, prioridade permanece texto opcional; enumeração lógica LOW/MEDIUM/HIGH foi aprovada na PLN-00, ainda sem migration. Provedor de identidade permanece texto, sem antecipar uma lista de provedores.
- Os estados da Foundation de planejamento, ocorrência, sessão e sincronização são enums; frequência é `DAILY`, `WEEKLY` ou `MONTHLY`. A aprovação posterior de PLANNED/PAUSED não altera este snapshot do schema. Não há estado derivado de atraso ou encerramento por passagem do tempo.

### Garantias no banco

FKs compostas incorporam `ownerId` em todas as associações de recursos, inclusive projeto/área, plano/projeto, tarefa/plano, ocorrência/tarefa, sessão/ocorrência e mapeamento/conexão/sessão. Inbox continua válida com `actionPlanId` nulo. Uma regra de recorrência por tarefa e `(taskId, recurrenceKey)` únicos impedem duplicação estrutural; o gerador da PLN-06 usa essa chave e o lock por proprietário.

Checks SQL garantem estimativa positiva quando informada, intervalo/versão de recorrência positivos, limites de mês/dias ISO, término da recorrência não anterior ao início, coerência entre `DONE` e `completedAt`, instantes finitos e `endAt > startAt`, dia ISO de disponibilidade, tentativas não negativas e versões positivas.

A extensão `btree_gist` permite excluir interseções de `tstzrange(startAt, endAt, '[)')` para sessões `SCHEDULED` do mesmo proprietário, inclusive sob concorrência. Intervalos adjacentes e usuários diferentes não conflitam. Sessões canceladas não bloqueiam o intervalo. Scheduling ainda deverá tratar erros, confirmação, disponibilidade externa e alterações em transação; a constraint não implementa o motor de agendamento.

Índices acompanham FKs e consultas por proprietário, status, prazo/data planejada e início de sessão. Índices únicos parciais SQL limitam uma conexão Calendar ativa por proprietário e um mapeamento ativo por conexão/sessão. `(connectionId, calendarId, externalEventId)` e o cursor por conexão/calendário são únicos. O calendário do mapeamento/cursor deve coincidir com o da conexão pela FK composta.

### Integrações e Platform: limites deliberados

O modelo lógico ainda não aprova enumerações de estados para conexões, mapeamentos ou processamento de outbox. O físico usa `isActive` em conexão/mapeamento apenas para garantir a unicidade ativa, e `processedAt` opcional no registro de outbox, sem inventar uma máquina de estados. A evolução de estados, payload, leases, retry e credenciais pertence às respectivas issues; não há OAuth, worker ou processador implementado.

`encryptedCredentials` e `encryptedNextSyncToken` são `BYTEA` opcionais, destinados exclusivamente a envelopes cifrados. Não há escritor desses campos nem dados de credenciais na seed. O tipo binário não prova criptografia: formato autenticado, chaves, rotação e persistência segura precisam ser definidos e testados antes da integração real. Ausência de credenciais não significa conexão operacional. O nome `isActive` representa apenas a seleção persistida, não comprova autorização Google válida.

`OutboxEvent.aggregateId` é UUID polimórfico, sem FK para um tipo de agregado ainda não fixado. Apenas o proprietário referencia `User`; o futuro serviço deverá garantir tipo/aggregateId coerentes e gravar alteração local + outbox na mesma transação. Os testes exercitam commit/rollback de persistência, sem processar mensagens.

Integridade referencial impede associações inválidas, mas não autoriza leituras ou alterações. A FND-05 implementa a base HTTP com guard e filtro por proprietário; futuros casos de uso devem manter essa fronteira. Não há RLS. Retenção e consentimento de produção continuam pendentes.

### Persistência de autenticação — FND-05

Migration adicional `20261217000300_authentication`; as duas anteriores permanecem intactas. User é a identidade interna, com UUID independente dos métodos. AuthPrincipal é o registro operacional Better Auth: PK/FK id igual a User.id, e-mail de login único, nome e verificação. Trigger cria User no mesmo INSERT transacional do principal. Dados anteriores não são reivindicados ou vinculados por e-mail; fixtures não concedem login.

AuthIdentity continua a fonte de métodos e preserva unicidade `(issuer, subject)`; índice `(provider, subject)` adapta o lookup da biblioteca aos dois provedores suportados. Google usa issuer canônico `https://accounts.google.com` e subject validado; e-mail usa `urn:cherry:email` e UUID interno após prova do endereço. Trigger impede alteração de proprietário, issuer, subject ou provider. Campos de compatibilidade do adapter para tokens/senha são opcionais; CHECK SQL obriga segredos Google e senha a permanecerem NULL.

AuthStore implementa o armazenamento autoritativo de sessões delegado à biblioteca: chave HMAC, valor cifrado, expiração e contador atômico de abuso. ownerId/sessionId/sessionCreatedAt são metadados para gerenciar sessões próprias; não contêm o token de sessão. Não há tabela AuthSession duplicada. Não confundir a sessão de login com Session de planejamento. O consumo de verificação usa DELETE RETURNING; remoção de métodos serializa no User via FOR UPDATE e impede remover o último. Vinculação requer prova e sessão recente. Ver [ADR-012](adr/012-authentication-provider.md).

### Evolução prevista (PLN-00; sem migration)

PLN-01 introduz archivedAt nullable de Area, nulo para todos os registros existentes; migration 20261217000600_area_archive preserva FKs e histórico. A validação automatizada verifica upgrade e banco vazio; evidência de execução no PR. Project não tem color e ActionPlan não tem início; ambos precisam de precisão por fronteira e de PLANNED/PAUSED no enum compartilhado. Evoluir cada recurso em sua issue, sem antecipar entidades ou migrar duas vezes o mesmo estado. Manter default ACTIVE e dados legados; validar restrições e compatibilidade de clientes. Prioridade hoje é String? em Project/Task; validar enum lógico em cada fronteira antes de eventual conversão física; não coerçar valores legados desconhecidos sem diagnóstico e decisão. Não modificar migrations aplicadas.


### Evolução de schema — PLN-02

A migration `20261218000100_project_planning` acrescenta PLANNED/PAUSED ao enum compartilhado, cor própria opcional e `startPrecision`/`duePrecision` (DAY/MONTH). Datas legadas não nulas recebem DAY, sem mudar a data ou a versão; datas ausentes permanecem nulas. Constraints exigem pareamento data/precisão e âncora no primeiro dia para MONTH; cor válida ou nula. Prioridade continua String? para não converter dados legados. A aplicação valida limites de período nas mutações, sem reescrever datas antigas nem planos de ação. Upgrade preserva colunas históricas; rollback exige estratégia de forward-fix porque reduzir o enum ou remover precisão descartaria dados novos. Não editar migrations aplicadas.

### Evolução física de planos de ação — PLN-03

A migration incremental `20261223000100_action_plan_planning` acrescenta `startDate`, `startPrecision` e `duePrecision` a ActionPlan, reutilizando CivilDatePrecision e PlanningStatus da PLN-02. Prazos existentes permanecem inalterados com precisão DAY; início desconhecido permanece null. Checks SQL garantem pareamento de data/precisão e âncora mensal no primeiro dia. Índice `(ownerId, projectId, position, id)` atende à listagem ordenada no projeto. Permanecem as FKs compostas e restritivas, identidade, posições, versões e vínculos históricos.

### Evolução física da recorrência — PLN-06

A migration incremental `20261227000100_recurrence_generation` acrescenta `generatedThrough` e `pausedOn`, ambas `DATE` e opcionais, a RecurrenceRule, e um check que exige dias da semana somente em regra semanal e dia do mês somente em regra mensal. Nenhuma linha existente é alterada; a aplicação não criava regras antes desta entrega.

### Validação e reversão

Validação da evolução usa banco descartável com registros legados, comparação de snapshots, banco vazio, seed idempotente e verificação de drift. Reversão operacional deve priorizar forward-fix por nova migration, sem remover precisão ou reescrever migrations aplicadas; nenhuma down migration destrutiva é introduzida.
