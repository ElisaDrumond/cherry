# Cherry — Débito técnico

Registro central de pendências técnicas explicitamente adiadas. Não substitui issues, critérios de aceitação ou checks obrigatórios. Prioridades propostas: P1 (alto), P2 (médio), P3 (baixo). Status: Aberto, Em andamento, Resolvido. Ao resolver, registrar PR e evidência de validação.

## Pendências abertas

| ID | Origem / módulo | Prioridade | Impacto | Ação proposta | Status |
| --- | --- | --- | --- | --- | --- |
| TD-001 | PLN-02 / Projetos | P2 | Regressões de exclusão podem escapar do smoke | Cobrir cancelamento, exclusão de projeto vazio, confirmação nominal de projeto vinculado e persistência após recarregar | Aberto |
| TD-002 | PLN-02 / Projetos | P2 | Menu pode ficar invisível ou deslocado sem falha do clique programático | Testar hover real, foco, visibilidade e geometria do dropdown em cards, lista e detalhes; verificar regressão de Áreas | Aberto |
| TD-003 | PLN-02 / Integração Google Calendar | P1 | Exclusão local não garante limpeza de eventos externos ou tratamento de outbox | Antes de habilitar sync real, definir e testar limpeza externa, idempotência e tratamento de eventos pendentes conforme ADR-014 | Aberto |

## Contexto

- Origem: [PR #49](https://github.com/ElisaDrumond/cherry/pull/49), integrada em 23/12/2026.
- TD-001 e TD-002: cobertura adicional adiada por decisão da mantenedora. A validação manual de PLN-02 passou em 24/24 cenários; CI e checks da PR passaram. A exclusão vinculada foi testada no banco, não na interface.
- TD-003: limitação já documentada no contrato de exclusão; não implica falha de uma sincronização real já habilitada.
- Prioridades iniciais são propostas, revisáveis pela mantenedora.

## Modelo para novas pendências

| ID | Origem / módulo | Prioridade | Impacto | Ação proposta | Status |
| --- | --- | --- | --- | --- | --- |
| TD-XXX | Issue ou PR / módulo | P1, P2 ou P3 | Risco concreto | Correção e critério verificável | Aberto |

## Pendências resolvidas

Nenhuma registrada até o momento.
