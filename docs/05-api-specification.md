# 05 — API Specification

Estado: contrato REST preliminar, não executável. Gerar OpenAPI a partir dos DTOs e validar no CI durante implementação.

Exceção implementada na FND-03: `GET /api/v1/health` retorna HTTP 200 com `{"status":"ok"}`, sem autenticação ou detalhes internos. Verifica apenas a resposta da API, sem consultar banco ou integrações. Os contratos de negócio abaixo permanecem preliminares.

Base: `/api/v1`. JSON UTF-8. Autenticação de sessão da Cherry; autorização Calendar não substitui identidade. Identificadores UUID. Datas RFC 3339 com offset quando instante; `YYYY-MM-DD` para datas civis. Listas paginadas por cursor estável (`limit` padrão 25, máximo 100, propostos).

## Endpoints

| Método | Rota | Resultado |
|---|---|---|
| GET | /me | Perfil e preferências |
| PATCH | /me | Atualizar preferências |
| GET/POST | /areas | Listar/criar área |
| PATCH/DELETE | /areas/{id} | Editar/arquivar área sem excluir projetos |
| GET/POST | /projects | Listar/criar projeto |
| GET/PATCH/DELETE | /projects/{id} | Detalhe/editar/arquivar |
| GET/POST | /projects/{id}/plans | Listar/criar planos |
| PATCH/DELETE | /plans/{id} | Editar/arquivar plano |
| GET/POST | /tasks | Listar/criar tarefas; `planId=null` representa Inbox |
| GET/PATCH/DELETE | /tasks/{id} | Detalhe/editar/arquivar tarefa |
| PUT | /tasks/{id}/recurrence | Definir regra com escopo de mudança |
| GET | /occurrences | Filtrar por intervalo, projeto, status |
| PATCH | /occurrences/{id} | Alterar status, data ou exceção da ocorrência |
| GET/POST | /sessions | Listar/criar sessões |
| PATCH/DELETE | /sessions/{id} | Reagendar/cancelar |
| GET/PUT | /availability | Consultar/definir janelas de disponibilidade |
| GET | /calendar | Sessões locais e intervalos ocupados autorizados |
| GET | /today | Tarefas e sessões do dia no fuso do usuário |
| GET | /projects/{id}/progress | Progresso com intervalo explícito |
| POST | /integrations/google/authorize | Iniciar fluxo OAuth; retornar URL de autorização |
| GET | /integrations/google/callback | Validar state e concluir conexão |
| GET | /integrations/google | Estado e configuração da conexão |
| PUT | /integrations/google/availability-calendars | Selecionar calendários de consulta autorizados |
| POST | /integrations/google/sync | Solicitar reprocessamento |
| POST | /integrations/google/conflicts/{id}/resolve | Escolher resolução de conflito |
| DELETE | /integrations/google | Desconectar e revogar credenciais |
| POST | /webhooks/google/calendar | Receber sinal de mudança autenticado pelo canal |
| POST | /me/data-export | Solicitar exportação |
| DELETE | /me | Solicitar exclusão de conta, com reautenticação |

Os contratos semânticos de identidade estão abaixo; rotas concretas, callbacks, estratégia de sessão/refresh e execução de exportação serão validados junto ao provedor. Recursos de checklist podem integrar DTO de tarefa e estado de ocorrência no MVP.

## Exemplo — criar tarefa

`POST /api/v1/tasks` com `Idempotency-Key` em operações de criação sensíveis a repetição.

```json
{
  "actionPlanId": "9bca6cf3-e1e2-4fe2-8e25-2714425cbeaa",
  "title": "Praticar conversação",
  "estimateMinutes": 40,
  "priority": "MEDIUM",
  "dueDate": null,
  "recurrence": {"frequency":"WEEKLY","interval":1,"weekdays":[1,3,5],"startDate":"2027-01-11","timezone":"America/Sao_Paulo"}
}
```

Dias ISO 1=segunda a 7=domingo. Resposta `201 Created` inclui `id`, campos persistidos, `version` e timestamps. Regra ausente cria ocorrência única. Se recorrência for criada no mesmo comando, salvar atomicamente.

## Exemplo — reservar sessão

```json
{
  "occurrenceId":"29f36d62-753f-48c1-bdb9-621a54c5531a",
  "startAt":"2027-01-11T17:00:00-03:00",
  "endAt":"2027-01-11T17:40:00-03:00",
  "timezone":"America/Sao_Paulo"
}
```

Resposta ilustrativa `201 Created`:

```json
{
  "id":"b983d40a-d2fb-4aa5-9518-a34635c94c41",
  "occurrenceId":"29f36d62-753f-48c1-bdb9-621a54c5531a",
  "startAt":"2027-01-11T20:00:00Z",
  "endAt":"2027-01-11T20:40:00Z",
  "timezone":"America/Sao_Paulo",
  "status":"SCHEDULED",
  "syncStatus":"PENDING",
  "version":1
}
```

`PENDING` indica envio ainda não confirmado. Sem integração: `LOCAL_ONLY`. Não prometer evento Google no retorno inicial.

## Erros e concorrência

```json
{"code":"SCHEDULE_CONFLICT","message":"Existe um compromisso neste intervalo.","requestId":"req_example","details":{"retryable":false}}
```

400 payload inválido; 401 não autenticado; 403 ação sem permissão; 404 recurso ausente/não pertencente ao usuário; 409 conflito de agenda ou edição concorrente; 422 regra de negócio inválida; 429 rate limit; 503 dependência temporariamente indisponível. Não expor stacktrace.

PATCH utiliza `version` esperada (ou If-Match, padronizar em ADR); divergência retorna 409 ou 412 conforme contrato final. Repetição de chave idempotente com mesmo corpo retorna resultado anterior; corpo divergente retorna 409. Operações destrutivas com impacto em sessões devem exigir confirmação e listar impacto antes de aplicar.

## Contratos de identidade (propostos)

| Operação | Contrato semântico |
|---|---|
| Google sign-in | Iniciar OIDC e validar resposta no servidor; emitir sessão Cherry; não solicitar escopos Calendar |
| Solicitar magic link | Receber e-mail; resposta genérica 202; aplicar rate limit |
| Consumir magic link | Validar token, expiração, finalidade e uso único; estabelecer sessão sem expor token em logs |
| Logout / revogação | Invalidar sessão atual ou sessões selecionadas; não desconectar Calendar |
| Listar identidades | Retornar métodos associados, sem segredos ou tokens |
| Vincular / desvincular | Exigir reautenticação e prova do novo método; rejeitar identidade de outra conta ou remoção do último método |

Retornos de identidade devem impedir enumeração de contas, redirecionamentos abertos e vazamento de credenciais. O callback de `/integrations/google/callback` continua separado dos callbacks de login. Ver [ADR-009](adr/009-authentication.md).
