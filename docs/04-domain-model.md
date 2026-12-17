# 04 — Domain Model

Estado: proposta · nomenclatura de código em inglês.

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
| Area | id, ownerId, name, color, position |
| Project | id, ownerId, areaId?, title, objective, description?, startDate?, dueDate?, priority, status |
| ActionPlan | id, ownerId, projectId, title, description?, dueDate?, position, status |
| Task | id, ownerId, actionPlanId?, title, notes?, estimateMinutes?, dueDate?, priority, archivedAt? |
| ChecklistItem | id, taskId, label, position |
| RecurrenceRule | id, taskId, frequency, interval, weekdays?, monthDay?, startDate, endDate?, timezone, ruleVersion |
| TaskOccurrence | id, taskId, recurrenceKey, plannedDate?, dueDate?, status, completedAt?, checklistState, version |
| Session | id, occurrenceId, startAt, endAt, timezone, status, syncStatus, version |
| AvailabilityRule | id, ownerId, weekday, startLocal, endLocal, timezone |
| GoogleConnection | id, ownerId, externalAccountId, encryptedCredentials, calendarId, status |
| EventMapping | id, connectionId, sessionId, externalEventId, etag?, lastCommonVersion?, status |
| SyncCursor | connectionId, calendarId, nextSyncToken?, updatedAt |
| OutboxEvent | id, ownerId, type, aggregateId, version, attempts, nextAttemptAt, status |

Cardinalidade Session→EventMapping permite histórico de conexões; apenas um mapeamento ativo por sessão na conexão ativa. Chave única externa `(connectionId, calendarId, externalEventId)` (calendarId mantido no mapping ou escopo equivalente). Uma conexão Calendar ativa por usuário no MVP; não limita as identidades de login.

## Estados

- Projeto/plano: `ACTIVE`, `COMPLETED`, `ARCHIVED`. Conclusão explícita; progresso sozinho não altera estado.
- Ocorrência: `TODO`, `IN_PROGRESS`, `DONE`, `CANCELLED`. Atrasada é condição derivada, não estado armazenado.
- Sessão: `SCHEDULED`, `CANCELLED`. Passagem do tempo não conclui nem comprova trabalho.
- Sync: `LOCAL_ONLY`, `PENDING`, `SYNCED`, `FAILED`, `CONFLICT`. Estado independente do estado da sessão.

Reabrir `DONE` remove `completedAt` atual, preservando histórico de transição. Cancelar tarefa/ocorrência exige revisão de sessões futuras; não apagar sessões históricas.

## Recorrências

MVP: frequência diária, semanal por dias da semana e mensal por dia do mês. Intervalo inteiro positivo, término opcional. Para dia 29–31 inexistente em determinado mês, política proposta: pular o mês; confirmar na UI. Recorrência é calculada em data local da regra; sessão é independente e pode ser movida para outro dia.

Gerar ocorrências em horizonte móvel de 90 dias (proposta), com índice único `(taskId, recurrenceKey)`. Chave não recorrente `single`; recorrente por data local para regras com no máximo uma ocorrência/dia. Ocorrências únicas são criadas junto à tarefa. Ao editar série, oferecer “apenas esta” e “esta e futuras”; preservar histórico, exceções e sessões já agendadas até decisão explícita sobre impactos. Nunca gerar tarefas infinitas antecipadamente.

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

Tempo planejado = duração das sessões não canceladas no intervalo, recortadas aos limites. Tempo realizado exige registro explícito futuro; não inferir pela passagem do tempo.

## Invariantes de identidade

- `User.id` é estável. `AuthIdentity` é única por `(issuer, subject)`; Google usa `sub` validado, não o e-mail. Para magic link, usar o identificador estável do provedor ou identidade interna vinculada a endereço verificado.
- Nunca mesclar automaticamente contas apenas por igualdade de e-mail; colisão exige prova de controle da conta existente e vinculação explícita. Operação transacional com restrição única; não transferir uma identidade já vinculada a outro usuário.
- Não remover o último método de acesso. Vinculação/desvinculação e exclusão exigem autenticação recente; revogar sessões conforme política.
- `GoogleConnection` é independente de `AuthIdentity`; desconectar Calendar não exclui usuário, tarefas ou sessão Cherry. Uma conta Google de integração pode diferir da de login.
- `AuthSession` é modelo lógico; persistência e tokens de magic link podem ser gerenciados pelo provedor escolhido. Não persistir tokens em claro.
