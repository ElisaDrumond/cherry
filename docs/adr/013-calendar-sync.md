# ADR-013 — Cursor incremental e reconciliação idempotente de Calendar
Status: Accepted — direção e POC FND-08 aprovadas pela mantenedora
Data: 2026-12-17

## Contexto

Cherry mantém dados de planejamento próprios e representa sessões em calendário dedicado. O provider pode aplicar uma escrita antes de devolver resposta, retornar alterações paginadas, invalidar um cursor ou rejeitar uma atualização concorrente. A POC FND-07 confirmou os escopos mínimos para CRUD e freeBusy em agenda criada pelo app.

## Decisão

- Utilizar full sync e eventos incrementais com query estável, incluindo exclusões. Aplicar páginas em projeção temporária e publicar o novo cursor com a projeção somente após a última página. Serializar commits por conexão/calendário na implementação definitiva.
- Em 410 da listagem incremental, refazer full sync uma vez sem cursor e reconstruir apenas a projeção externa. Preservar sessões e tarefas locais, inclusive pendentes. Reconciliar diferenças antes de reenviar operações.
- ID externo determinístico derivado do UUID de sessão e propriedade privada de identidade. Repetição mantém o ID. Se criação retornar 409 ou resposta ambígua, buscar o ID e verificar a propriedade; não sobrescrever automaticamente evento de identidade diferente.
- Atualizar com If-Match usando o ETag conhecido; 412 significa conflito, não retry cego. A decisão de negócio sobre alterações simultâneas preserva versões e exige resolução.
- No MVP, associar outbox/idempotência por agregado e versão; manter cursor cifrado, mappings e estado da projeção no PostgreSQL. Não introduzir Redis, webhook ou worker agora.
- POC local com agenda descartável e dados sintéticos, sem persistência de tokens/cursor e sem alterar dados reais. 410 injetado explicitamente, outros cenários controlados e reais quando disponíveis.

## Alternativas consideradas

Full sync em toda consulta aumenta tráfego e não comprova recuperação incremental. Last-write-wins e IDs aleatórios a cada retry podem perder alterações ou duplicar eventos. Persistir cursor antes de completar páginas pode omitir mudanças após falha. Excluir planejamento local na recuperação de 410 viola a independência da Cherry.

## Consequências

Mais estado e reconciliação na fase Execution, necessidade de transação e controle de concorrência. Erros de permissão, quota ou rede permanecem distintos de cursor inválido; política de retry/backoff e resolução de conflitos será implementada com o worker. Não há garantia de exactly-once no transporte, nem garantia de ausência de conflito no agendamento.

## Evidência e revisão

FND-08: testes controlados e POC real de full/incremental, duplicatas e precondição 412; recuperação 410 injetada com full sync real. Execução real aprovada pela mantenedora em 17/12/2026, incluindo 412 e recuperação de 410 injetado. Mantenedora autorizou o merge após solicitação de confirmação dos checks locais; logs completos não foram compartilhados. CI será validada em FND-09. Reavaliar comportamento de ACL, múltiplas páginas, limites, watch e credenciais antes da integração persistente.

Referências oficiais: [sync](https://developers.google.com/workspace/calendar/api/guides/sync), [events.list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list), [erros](https://developers.google.com/workspace/calendar/api/guides/errors), [ETags](https://developers.google.com/workspace/calendar/api/guides/version-resources).
