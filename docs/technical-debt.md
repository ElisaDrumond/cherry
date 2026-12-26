# Cherry — Débito técnico

Registro central de pendências técnicas explicitamente adiadas. Não substitui issues, critérios de aceitação ou checks obrigatórios. Prioridades propostas: P1 (alto), P2 (médio), P3 (baixo). Status: Aberto, Em andamento, Resolvido. Ao resolver, registrar PR e evidência de validação.

## Pendências abertas

| ID | Origem / módulo | Prioridade | Impacto | Ação proposta | Status |
| --- | --- | --- | --- | --- | --- |
| TD-001 | PLN-02 / Projetos | P2 | Regressões de exclusão podem escapar do smoke | Cobrir cancelamento, exclusão de projeto vazio, confirmação nominal de projeto vinculado e persistência após recarregar | Aberto |
| TD-002 | PLN-02 / Projetos | P2 | Menu pode ficar invisível ou deslocado sem falha do clique programático | Testar hover real, foco, visibilidade e geometria do dropdown em cards, lista e detalhes; verificar regressão de Áreas | Aberto |
| TD-003 | PLN-02 / Integração Google Calendar | P1 | Exclusão local não garante limpeza de eventos externos ou tratamento de outbox | Antes de habilitar sync real, definir e testar limpeza externa, idempotência e tratamento de eventos pendentes conforme ADR-014 | Aberto |
| TD-004 | PLN-03 / Planos de ação | P1 | Criar um plano pode duplicar o registro quando o servidor grava, mas a resposta se perde ou chega ilegível: a interface mostra erro e o formulário continua pronto para reenviar | Tarefa própria: chave de idempotência na criação ou, no mínimo, orientar a conferir a lista antes de repetir; testar resposta perdida e corpo inválido após 201 sem segundo registro | Aberto |
| TD-005 | PLN-03 / Planos de ação | P3; P1 a partir da PLN-04 | A recusa de excluir plano com tarefas mostra que o plano "mudou" e sugere tentar de novo, o que nunca resolve | Antes de a PLN-04 permitir criar tarefas: código de erro estável na API e mensagem própria orientando arquivar; o smoke deve exigir essa mensagem | Aberto |
| TD-006 | PLN-03 / Testes de hooks | P3 | Regressões na trava de envio duplo, na saída da tela durante a operação e no 401 da própria mutação não seriam detectadas por teste de hook | Cobrir os três casos na Fase 3 do [plano de refatoração](frontend-refactoring-plan.md), antes de consolidar os hooks na Fase 4 | Aberto |

## Contexto

- Origem: [PR #49](https://github.com/ElisaDrumond/cherry/pull/49), integrada em 23/12/2026.
- TD-001 e TD-002: cobertura adicional adiada por decisão da mantenedora. A validação manual de PLN-02 passou em 24/24 cenários; CI e checks da PR passaram. A exclusão vinculada foi testada no banco, não na interface.
- TD-003: limitação já documentada no contrato de exclusão; não implica falha de uma sincronização real já habilitada.
- TD-004 a TD-006: registradas em 26/12/2026 após a revisão independente da Fase 1 da refatoração do frontend; adiadas por decisão da mantenedora por não serem bloqueantes. Classificação da revisão: TD-004 importante; TD-005 e TD-006 menores. TD-004 é anterior à Fase 1 e não afeta edição, arquivamento ou exclusão, protegidos por versão. TD-005 só ocorre hoje com tarefas inseridas diretamente no banco.
- Prioridades iniciais são propostas, revisáveis pela mantenedora.

## Modelo para novas pendências

| ID | Origem / módulo | Prioridade | Impacto | Ação proposta | Status |
| --- | --- | --- | --- | --- | --- |
| TD-XXX | Issue ou PR / módulo | P1, P2 ou P3 | Risco concreto | Correção e critério verificável | Aberto |

## Pendências resolvidas

Nenhuma registrada até o momento.
