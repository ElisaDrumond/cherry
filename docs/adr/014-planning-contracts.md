# ADR-014 — Contratos e precisão temporal de Planning

Status: Accepted — regras de produto e direção técnica aprovadas pela mantenedora na PLN-00
Data: 2026-12-17

## Contexto

PLN-00 (#37): a mantenedora aprovou hierarquia e Inbox, período previsto aproximado ou exato, cinco estados explícitos de projeto/plano, estimativas por tarefa e agregação, cor própria/herdada, arquivamento preservando histórico e navegação cards/lista. A API atual só tem leitura mínima de projeto; AuthGuard global protege rotas. Area não tem arquivamento, Project não tem cor, ActionPlan não tem início, enum atual não tem PLANNED/PAUSED. Há campos DATE, version, FKs compostas e migrations com integridade já testadas. Nenhum desses campos novos está implementado.

## Decisão

1. Representar fronteiras civis de planejamento por dia/mês e precisão explícita, usando DATE existente como âncora canônica no mês e preservando precisão na resposta e na interface. Datas legadas não nulas são DAY. Null significa ausência, jamais data presumida. API e regras detalhadas nas seções PLN-00 de Domínio e API; não converter dia civil em instante nem armazenar string de apresentação como fonte temporal.
2. Concorrência otimista nos recursos Planning: versão esperada em payload, comparação e incremento em uma escrita atômica filtrada pelo proprietário; 409 no conflito próprio. Session/guard e Origin existentes continuam autoritativos; não expor dados ORM nem aceitar ownerId do cliente. Paginação keyset (position,id) de áreas, limit 25/100, sem antecipar bibliotecas.
3. Arquivamento reversível sem exclusão física de área (regra de exclusão revisada no aditivo PLN-01 abaixo); status explícitos de projeto/plano, incluindo PLANNED e PAUSED; não duplicar estado anterior, restaurar com escolha explícita do estado. Estado não muda por tempo/progresso. Cor de projeto derivada quando não definida. Prioridades opcionais validadas, sem herança. Estimado/restante derivados por ocorrência e intervalo, separados de agendado e realizado.
4. Entregar evolução de schema nas issues reais: PLN-01 somente archivedAt de Area e índices justificados; PLN-02 cor, precisão e status de Project; PLN-03 precisão e campos de ActionPlan (reutilizar enum compartilhado já migrado); tarefas/recorrência e métricas nas respectivas issues. Preservar dados e migrations antigas, testar upgrade, banco vazio e drift. Não inserir microserviços, pacotes, abstrações ou mudanças de auth especulativas. Validar enum lógico de prioridade antes de conversão física e preservar dados legados.
5. Blocos de foco multi-tarefa e suas relações com Session/EventMapping serão decididos em Execution; nenhum ajuste nessa relação agora. Atualizar decisões futuras de recorrência quando PLN-06/07 forem refinadas.

## Alternativas

- Exigir dia exato: simples, mas obriga datas falsas e inviabiliza planejamento aproximado.
- Armazenar apenas texto de apresentação: difícil validar/ordenar/filtrar e manter consistência.
- Guardar limites livres sem precisão: flexível, mas perde intenção de mês versus dia; usar âncora + precisão evita cópias e mantém intervalo derivado.
- If-Match/ETag em paralelo a version já existente: redundante; escolher um mecanismo nos endpoints de Planning.
- Excluir área em cascata ou desassociar silenciosamente: perde contexto/histórico. Usar archive explícito para áreas vinculadas.
- Reestruturar tudo antes da primeira feature: alto risco e complexidade desnecessária; migrações incrementais por consumidor.

## Consequências e evidência

O modelo lógico/contratos estão documentados; sem alteração executável na PLN-00. Implementar cada migração com testes de versões/isolamento, preservar leitura mínima anterior e provar round-trip dia/mês sem dia fictício. Atualizar este ADR ou registrar decisão substituta se a implementação mostrar necessidade. Ver [Domínio](../04-domain-model.md), [API](../05-api-specification.md) e [PRD](../02-product-requirements.md). Aprovação explícita da mantenedora em 17/12/2026; merge condicionado aos checks. Decisão não comprova implementação.

## Aditivo — revisão PLN-01 (18/12/2026)

Na revisão manual, a mantenedora solicitou a opção de excluir áreas, mantendo a edição de nome e cor, arquivamento e restauração. A decisão 3 passa a permitir exclusão física explícita de áreas sem projetos vinculados, ativas ou arquivadas, com confirmação na UI e verificação de versão/proprietário no servidor. Uma área vinculada a qualquer projeto continua protegida pela FK restritiva, sem exclusão em cascata e sem desassociação silenciosa. Arquivamento continua sendo o caminho reversível. Nenhuma migration nova é necessária.

## Aditivo — revisão PLN-02 (23/12/2026)

A mantenedora aprovou exclusão física explícita de projetos, inclusive com planos e tarefas vinculados. Arquivamento continua reversível e não remove filhos. Para excluir, a interface solicita confirmação simples se não houver planos e exige o título exato se houver. O servidor revalida proprietário, versão e presença de planos; dependências locais são removidas em transação, sem excluir a área nem tarefas Inbox independentes. Preservar FKs restritivas; não introduzir cascade de schema. A integração externa ainda exige definição de limpeza de eventos e outbox antes de sincronização real. Ver contrato PLN-02 na especificação da API. A decisão e os testes adicionados não substituem a validação de CI e homologação.

## Aditivo — fundação backend PLN-03 (23/12/2026)

Decisões aprovadas pela mantenedora durante esta implementação: ordenar planos como Áreas (posição calculada no servidor, novos/restaurados no fim, before/after com versões de origem/destino); bloquear todas as mutações de planos enquanto o projeto estiver arquivado, preservando consultas; reutilizar a política de revisão/expectedFutureSessions de Projetos ao arquivar plano, sem modificar filhos. O DTO consumidor de avisos por divergência de períodos permanece adiado. Datas civis/validação e estados já aprovados permanecem; a restrição de início passado da revisão de Projetos não foi generalizada para planos. Nenhum módulo de tarefas, calendário, recorrência ou Cleo e nenhuma interface visual são entregues nesta etapa. A issue #40 permanece parcialmente atendida até a jornada visual e seus testes.

## Aditivo — exclusão de planos PLN-03 (26/12/2026)

A mantenedora aprovou a exclusão física explícita de planos de ação sem tarefas vinculadas, formalizando o comportamento implementado durante a PLN-03. A interface pede confirmação nominal; o servidor revalida proprietário, versão, projeto não arquivado e ausência de tarefas na mesma transação. Plano com tarefas retorna 409 e só pode ser arquivado: não há cascata nem desvinculação silenciosa. Preservar FKs restritivas; nenhuma migration é necessária. Arquivamento continua sendo o caminho reversível. A exclusão do projeto inteiro mantém a regra própria da revisão PLN-02.

## Aditivo — tarefas PLN-04 (26/12/2026)

Decisões aprovadas pela mantenedora no plano da PLN-04: tarefa não tem exclusão física, apenas arquivamento reversível com revisão de sessões; plano ou projeto arquivado bloqueia mutações de suas tarefas; editar o prazo acompanha a ocorrência única somente enquanto aberta; item de checklist com marcação registrada não pode ser removido; listagem ordenada pelas mais recentes, sem posição manual. Plano com qualquer tarefa, inclusive arquivada, continua sem exclusão. A interface usa uma tela própria para o plano e um item Inbox na navegação. Conclusão, reabertura, cancelamento e marcação do checklist permanecem na PLN-05; mover tarefa da Inbox, na PLN-08. Nenhuma migration foi necessária: o schema da FND-04 já comporta o contrato.

## Aditivo — estados e checklist por ocorrência PLN-05 (26/12/2026)

Decisões aprovadas pela mantenedora no plano da PLN-05:

- Transições explícitas: TODO para IN_PROGRESS, DONE ou CANCELLED; IN_PROGRESS para TODO, DONE ou CANCELLED; DONE para TODO ou IN_PROGRESS; CANCELLED para TODO. Qualquer outra, inclusive repetir o estado, retorna 409.
- O servidor define `completedAt` ao concluir e limpa ao reabrir. A tabela `OccurrenceTransition`, somente de inserção, preserva o histórico e é gravada na mesma transação do estado. A migration não infere transições de registros anteriores. Não há tela nem endpoint de histórico nesta entrega.
- Concluir ou cancelar com sessões futuras ou em andamento exige a contagem revisada; nenhuma sessão é alterada.
- Checklist só é marcado com a ocorrência aberta. Horário e checklist completo não mudam o estado.
- Arquivar a tarefa e cancelar a ocorrência são independentes: um não altera o outro.
- `GET /occurrences` alimenta as listas do plano e da Inbox. Filtros por intervalo e projeto ficam para a issue que os consumir.

## Aditivo — geração de recorrências PLN-06 (27/12/2026)

Decisões aprovadas pela mantenedora no plano da PLN-06:

- Mês sem o dia escolhido é pulado, com aviso na interface.
- Horizonte móvel de 90 dias, que sempre alcança a próxima data e respeita o término. A geração ocorre ao criar a tarefa e ao abrir a lista, sem worker. Contrapartida: `GET /occurrences` pode gravar ocorrências, de forma idempotente, e quem não abre a lista não recebe datas novas.
- O fuso vem do dispositivo na criação, é validado e persistido na regra e nunca muda sozinho.
- A lista mostra uma linha por série; as demais datas continuam consultáveis e utilizáveis individualmente, inclusive para sessões futuras.
- A data da ocorrência é também o seu prazo.
- A repetição é definida só na criação. Converter, alterar ou encerrar uma série pertence à PLN-07.
- Arquivar tarefa, plano ou projeto pausa a série; restaurar continua de hoje. Isso revisa, apenas para séries, a regra da PLN-04 de manter ocorrências intactas: as geradas antecipadamente para o período arquivado e nunca usadas são removidas na restauração. As que tiveram uso são preservadas.
- Ausência longa sem arquivamento gera as datas perdidas, em etapas limitadas por leitura.
