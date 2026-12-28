# Cherry — Débito técnico

Registro central de pendências técnicas explicitamente adiadas. Não substitui issues, critérios de aceitação ou checks obrigatórios. Prioridades propostas: P1 (alto), P2 (médio), P3 (baixo). Status: Aberto, Em andamento, Resolvido. Ao resolver, registrar PR e evidência de validação.

## Pendências abertas

| ID | Origem / módulo | Prioridade | Impacto | Ação proposta | Status |
| --- | --- | --- | --- | --- | --- |
| TD-001 | PLN-02 / Projetos | P2 | Regressões de exclusão podem escapar do smoke | Cobrir cancelamento, exclusão de projeto vazio, confirmação nominal de projeto vinculado e persistência após recarregar | Aberto |
| TD-002 | PLN-02 / Projetos | P2 | Menu pode ficar invisível ou deslocado sem falha do clique programático | Testar hover real, foco, visibilidade e geometria do dropdown em cards, lista e detalhes; verificar regressão de Áreas | Aberto |
| TD-003 | PLN-02 / Integração Google Calendar | P1 | Exclusão local não garante limpeza de eventos externos ou tratamento de outbox | Antes de habilitar sync real, definir e testar limpeza externa, idempotência e tratamento de eventos pendentes conforme ADR-014 | Aberto |
| TD-004 | PLN-03 e PLN-04 / Planos de ação e tarefas | P1 | Criar um plano ou uma tarefa pode duplicar o registro quando o servidor grava, mas a resposta se perde ou chega ilegível: a interface mostra erro e o formulário continua pronto para reenviar | Tarefa própria: chave de idempotência na criação ou, no mínimo, orientar a conferir a lista antes de repetir; testar resposta perdida e corpo inválido após 201 sem segundo registro | Aberto |
| TD-006 | PLN-03 / Testes de hooks | P3 | Regressões na trava de envio duplo, na saída da tela durante a operação e no 401 da própria mutação não seriam detectadas por teste de hook | Cobrir os três casos na Fase 3 do [plano de refatoração](frontend-refactoring-plan.md), antes de consolidar os hooks na Fase 4 | Aberto |
| TD-007 | PLN-05 / Checklist por ocorrência | P3 | Marcar outro item enquanto a marcação anterior ainda é salva ignora o segundo clique; a caixa permanece no estado salvo, sem perda de dados, mas em conexão lenta é preciso repetir | Enfileirar as marcações com a versão mais recente da ocorrência e testar dois cliques seguidos com resposta atrasada | Aberto |
| TD-008 | Reformulação visual / E-mail de entrada | P3 | O aplicativo diz “o Cherry”, e o e-mail de entrada ainda diz “a Cherry”, porque o texto está na API | Alinhar assunto e corpo do e-mail em uma tarefa de API | Aberto |
| TD-009 | Reformulação visual / Sessões | P2 | Entrar de novo por causa de uma ação sensível cria outra sessão; a anterior continua na lista de dispositivos até expirar ou ser revogada, embora o navegador já não a use | Decidir na API se o novo login encerra a sessão anterior do mesmo navegador e testar a troca | Aberto |
| TD-010 | Reformulação visual / Planos no celular | P3 | O nome do plano tem 32px de altura no toque, abaixo dos 44px do design system; atende ao mínimo de 24px da WCAG 2.2 AA, e o botão de expandir ao lado tem 44px | Ampliar a área de toque sem aumentar a linha aprovada | Aberto |
| TD-011 | PLN-06 / Checklist histórico | P2 | O checklist pertence à tarefa: um item adicionado, renomeado ou reordenado depois aparece também nas datas já concluídas ou canceladas, que deixam de mostrar o que existia ao encerrá-las | Preservar os itens de cada ocorrência encerrada e testar adição, renomeação e reordenação sem mudança nas datas anteriores | Aberto |
| TD-012 | PLN-06 / Fuso da conta | P2 | Toda conta nasce em UTC e não há tela para mudar; “hoje” em projetos e planos e o horário de conclusão podem aparecer com o dia ou a hora errados. Regras de recorrência não são afetadas, porque guardam o próprio fuso | Permitir configurar o fuso IANA da conta, definir o valor inicial e testar a virada do dia, sem alterar o fuso das séries existentes | Aberto |
| TD-013 | PLN-06 / Geração de ocorrências | P2 | Datas novas só são criadas ao abrir a lista do plano ou da Inbox; calendário, Meu Dia e lembretes podem não encontrar datas de séries que ninguém abriu | Gerar sem depender da abertura da lista, reutilizando a geração idempotente e limitada, e testar execução repetida e simultânea à leitura | Aberto |

## Contexto

- Origem: [PR #49](https://github.com/ElisaDrumond/cherry/pull/49), integrada em 23/12/2026.
- TD-001 e TD-002: cobertura adicional adiada por decisão da mantenedora. A validação manual de PLN-02 passou em 24/24 cenários; CI e checks da PR passaram. A exclusão vinculada foi testada no banco, não na interface.
- TD-003: limitação já documentada no contrato de exclusão; não implica falha de uma sincronização real já habilitada.
- TD-004 a TD-006: registradas em 26/12/2026 após a revisão independente da Fase 1 da refatoração do frontend; adiadas por decisão da mantenedora por não serem bloqueantes. Classificação da revisão: TD-004 importante; TD-005 e TD-006 menores. TD-004 é anterior à Fase 1 e não afeta edição, arquivamento ou exclusão, protegidos por versão.
- TD-007: registrada em 27/12/2026 na revisão do diff da PLN-05; não bloqueante.
- TD-008 a TD-010: registradas em 27/12/2026 na revisão final da reformulação visual; não bloqueantes.
- TD-011 a TD-013: registradas em 27/12/2026 na aprovação da PLN-06, a pedido da mantenedora, para as próximas entregas; não bloqueantes.
- Prioridades iniciais são propostas, revisáveis pela mantenedora.

## Modelo para novas pendências

| ID | Origem / módulo | Prioridade | Impacto | Ação proposta | Status |
| --- | --- | --- | --- | --- | --- |
| TD-XXX | Issue ou PR / módulo | P1, P2 ou P3 | Risco concreto | Correção e critério verificável | Aberto |

## Pendências resolvidas

| ID | Origem / módulo | Resolução | Evidência |
| --- | --- | --- | --- |
| TD-005 | PLN-03 / Planos de ação | A recusa de excluir plano com tarefas usa o código estável `PLAN_HAS_TASKS` e orienta arquivar o plano. Resolvida em 26/12/2026, no início da PLN-04 (#41), antes de tarefas poderem ser criadas | Testes do filtro de erros, HTTP, cliente, hook e smoke, que exige a mensagem |
