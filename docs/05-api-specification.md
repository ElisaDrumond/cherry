# 05 — API Specification

Estado: autenticação e leitura mínima implementadas na FND-05 conforme seção específica abaixo; contratos de Planning refinados na PLN-00 (baseline técnica aprovada, não implementados); demais contratos REST são preliminares. Gerar OpenAPI a partir dos DTOs e validar no CI durante a evolução dos contratos.

Exceção implementada na FND-03: `GET /api/v1/health` retorna HTTP 200 com `{"status":"ok"}`, sem autenticação ou detalhes internos. Verifica apenas a resposta da API, sem consultar banco ou integrações. Os contratos de negócio abaixo permanecem preliminares.

Base: `/api/v1`. JSON UTF-8. Autenticação de sessão da Cherry; autorização Calendar não substitui identidade. Identificadores UUID. Datas RFC 3339 com offset quando instante; `YYYY-MM-DD` para dias civis; mês previsto de projeto/plano `YYYY-MM`, sem expansão em resposta para dia inventado. Listas de Planning paginadas por cursor estável (`limit` padrão 25, máximo 100).

## Endpoints

### Contratos implementados — FND-05

Rotas protegidas por padrão. Exceções públicas explícitas: health, capacidades, início Google, callback Google, solicitação/confirmação de e-mail. Mutações exigem Origin exata de `AUTH_ORIGIN` e rejeitam Fetch Metadata cross-site. Sessão via cookie; retornos privados têm `Cache-Control: no-store`. Ausência/sessão inválida retorna 401; reautenticação necessária retorna 403. Erros seguem o formato nativo NestJS nesta etapa; a padronização de todos os contratos preliminares abaixo não foi antecipada.

| Método | Rota relativa a /api/v1 | Contrato |
| --- | --- | --- |
| GET | /auth/capabilities | Público: `{google:boolean,magicLink:true}` |
| POST | /auth/email/request | Público: `{email}`; 202 com mensagem genérica, inclusive quando limitado ou SMTP falha |
| POST | /auth/email/confirm | Público: `{token,link?:boolean}`; 200 `{authenticated:true}` e cookie; link exige sessão recente e proprietário correspondente |
| POST | /auth/google | Público: 200 `{url}` e cookie de state; destinos fixados no servidor |
| GET | /auth/engine/callback/google | Público: verifica state/PKCE/ID token, cria sessão e redireciona à origem fixa; falha retorna `/?authError=failed` |
| GET | /me | `{id,email,timezone,locale}` do User autenticado |
| GET | /projects/:id | Leitura mínima `{id,title,status}`; WHERE id + ownerId autenticado; 404 para inexistente ou outro proprietário |
| GET | /auth/methods | Métodos próprios: `{id,provider,verifiedEmail}[]` |
| POST | /auth/link/google | Sessão recente: `{url}` para provar Google; callback preso à mesma sessão |
| POST | /auth/link/email | Sessão recente: 202; prova enviada ao e-mail de login da própria conta |
| DELETE | /auth/methods/:id | Sessão recente: `{removed:true}`; 403 para último método ou método alheio |
| GET | /auth/sessions | Sessões próprias: `{id,createdAt,expiresAt,isCurrent}[]`; sem bearer token |
| DELETE | /auth/sessions/:id | Sessão recente: `{revoked:true}`; filtro por proprietário, resposta idempotente também para sessão alheia |
| POST | /auth/logout | Revoga a sessão atual, expira cookie; `{authenticated:false}` |

E-mail sintaticamente inválido/token malformado/UUID inválido retorna 400 (projeto inválido: 404). Token expirado/consumido retorna 401. `/auth/engine` não é um proxy público genérico: somente o callback Google está montado. GET de verificação de magic link não existe e não consome prova. Campos de redirecionamento e ownerId fornecidos pelo cliente não são usados como autoridade. Endpoints de planejamento restantes na tabela abaixo continuam preliminares.

| Método | Rota | Resultado |
|---|---|---|
| GET | /me | Perfil e preferências |
| PATCH | /me | Atualizar preferências |
| GET/POST | /areas | Listar/criar área |
| GET/PATCH/DELETE | /areas/{id} | Detalhe, edição, arquivamento/restauração e exclusão sem projetos vinculados |
| PATCH | /areas/order | Reordenar áreas ativas |
| GET/POST | /projects | Listar/criar projeto |
| GET/PATCH/DELETE | /projects/{id} | Detalhe/editar/transicionar status explicitamente, incluindo arquivar/restaurar e excluir com confirmação |
| GET/POST | /projects/{id}/plans | Listar/criar planos |
| GET/PATCH/DELETE | /plans/{id} | Detalhe/editar/transicionar status e excluir sem tarefas vinculadas |
| GET/POST | /tasks | Listar/criar tarefas; `actionPlanId=null` representa Inbox |
| GET/PATCH | /tasks/{id} | Detalhe, edição, checklist e arquivamento/restauração; sem exclusão física |
| PUT | /tasks/{id}/recurrence | Alterar regra com escopo de mudança (PLN-07); a criação usa `POST /tasks` (PLN-06) |
| GET | /occurrences | Listar ocorrências de um plano ou da Inbox, com filtro de arquivamento e estado (PLN-05); intervalo e projeto em issue futura |
| GET/PATCH | /occurrences/{id} | Detalhe com impacto em sessões e mudança de estado (PLN-05); data e exceção em PLN-07 |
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

## Contratos de Planning — PLN-00 (aprovados como baseline)

Reutilizar AuthGuard global (sessão, Origin e Cache-Control). Owner obtido exclusivamente de AuthenticatedRequest.userId; nenhum ownerId de cliente aceito nas mutações. Todas as consultas e relacionamentos filtram proprietário antes de responder; FK composta não substitui autorização. Usar DTOs explícitos validados em runtime, não retornar Prisma cru; campos desconhecidos são rejeitados. Acesso sem sessão 401, Origin inválida 403, recurso inexistente/alheio 404 sem distinção. JSON, UUID e payload inválidos 400 (preservar GET /projects/:id inválido com 404 como contrato histórico). Erros sanitizados no filtro global: não retornar dados privados. Versionamento otimista: PATCH exige version positiva esperada no corpo; atualizar atomicamente com id+ownerId+version e incrementar. Recurso inexistente/alheio 404; estado obsoleto próprio 409 (UI oferece atualizar e rever edição, sem sobrescrever). Sem If-Match paralelo nesta fase. Ver [ADR-014](adr/014-planning-contracts.md).

### Áreas — PLN-01 (implementação em revisão)

| Método | Rota /api/v1 | Entrada e resultado |
|---|---|---|
| GET | /areas | query state=active (padrão) / archived / all, limit e cursor; 200 com {items, nextCursor} |
| POST | /areas | {name, color?}; 201 com AreaDto; área inicialmente ativa |
| GET | /areas/:id | 200 com AreaDto própria, inclusive arquivada |
| PATCH | /areas/:id | {version, name?, color?, archived?}; 200 com AreaDto atualizada |
| PATCH | /areas/order | {id, version, targetId, targetVersion, placement: before/after}; 200 com {reordered: true} |
| DELETE | /areas/:id | {version}; 200 com {deleted: true} se não houver projetos vinculados |

AreaDto: id, name, color (string #RRGGBB ou null), position (inteiro de 0 a 2147483647), archivedAt (instante RFC 3339 ou null), createdAt, updatedAt, version. Não retornar ownerId como autoridade de UI. Nome trim não vazio (limite técnico inicial 120 caracteres); não impor unicidade de nome sem requisito. Cor opcional/null; paleta existente na interface; validar formato HEX e normalizar maiúsculas. position é somente leitura; novas áreas e áreas restauradas entram no fim da lista ativa. Desempate por id para registros antigos. PATCH exige pelo menos um campo alterável além da versão; omitir mantém valor, null só em color. archived=true preenche archivedAt pelo servidor se não arquivada; false restaura limpando; cliente não fornece timestamp. DELETE é explícito e definitivo somente se não houver nenhum projeto vinculado, inclusive arquivado. Exige versão atual e proprietário, com 404 para ausente/estrangeira, 409 para conflito de versão ou projeto vinculado e 400 para payload inválido. A restrição de FK protege também contra novas atribuições concorrentes; nunca desassociar nem excluir projetos em cascata. Projetos vinculados permanecem intactos; na PLN-02, impedir novas atribuições à área arquivada (409 para área própria arquivada) preservando associação existente. Serializar as duas operações concorrentes (arquivar e atribuir) no mesmo recurso de área em transação na PLN-02, evitando check-then-write vulnerável a corrida. Sem cascade, nem alterar versão dos projetos ao mudar a cor da área.

A implementação de PLN-01 usa controller/service de áreas e validação runtime dedicada; o guard e filtro global permanecem os mesmos. Respostas de sucesso selecionam somente os campos do DTO, sem ownerId. PLN-02 bloqueia novas associações a áreas arquivadas e serializa as mutações de áreas/projetos com o mesmo lock transacional do proprietário; vínculos anteriores permanecem válidos.

Reordenação: origem e destino devem ser áreas ativas distintas do proprietário. A posição é calculada no servidor, em transação, e versões das áreas cuja posição mudar são incrementadas. Retornar 404 para referências indisponíveis ou de outro proprietário, 409 para versões desatualizadas e 400 para payload inválido. Criação, edição/arquivamento/restauração, exclusão e reordenação são serializados por proprietário. A interface reúne as páginas ativas para permitir arrastar entre todas as áreas visíveis, sem enviar posições numéricas.

Paginação: query limit inteiro 1–100, padrão 25; ordem (position, id) ascendente com cursor opaco representando chave e filtro selecionado; validar payload/tipo/filtro, sem confiar nele para autorizar. Devolver nextCursor null no fim. Sem promessa de snapshot entre páginas editadas; após mutação recarregar a lista. Não retornar total/count adicional sem consumidor. POST não deve ser repetido automaticamente após timeout; verificar lista antes de reenviar (idempotency keys com persistência somente quando política e caso sensível forem definidos).

### Projetos e planos — PLN-02/03

Preservar GET /projects/:id já existente (id, title, status, mesmo filtro de owner); expandir contrato na PLN-02 sem rota concorrente no controller de autenticação. Projeto cria com title obrigatório; areaId, objective, description, color, priority, startDate e dueDate opcionais/null. Plano cria em projeto próprio, com title, description?, position?, startDate?, dueDate?. Início e término de ambos aceitam null, dia YYYY-MM-DD ou mês YYYY-MM sem dia inventado; converter para representação de domínio com precisão explícita. Entrada de mês inválido, dia impossível ou início definitivamente posterior ao fim: 400. Divergência entre datas de pai/filho gera aviso não bloqueante; DTO de avisos finalizado na issue que tiver consumidor. Ao editar datas não deslocar outros registros. Título trim não vazio; validar limites na issue, sem inventar valores padrão em opcionais.

Status de criação PLANNED ou ACTIVE (ACTIVE default); PATCH status permite transição explícita entre cinco estados do domínio; restauração seleciona estado não arquivado. Projetos/planos arquivados não entram no filtro padrão; listagens filtram área própria/status, com opção sem área e acesso a arquivados. Cor de projeto efetiva é derivada e não persistida separadamente. priority null/LOW/MEDIUM/HIGH independente de tarefa. Quando existir impacto em sessões futuras, apresentar impacto e confirmar antes de cancelamento/replanejamento; a implementação da transição não pode apagar ou cancelar sessões automaticamente, e o contrato de confirmação/impacto deverá ser fechado na issue responsável. Não avançar Execution.

### Fundação backend de planos — PLN-03 (etapa sem interface)

| Método | Rota /api/v1 | Contrato |
| --- | --- | --- |
| GET | /projects/:projectId/plans | `{items,nextCursor}`; status=current/all/estado explícito, limit 25/100, cursor por position/id vinculado ao projeto e filtro |
| POST | /projects/:projectId/plans | `{title,description?,startDate?,dueDate?,status?}`; 201 com PlanDto; posição atribuída no servidor |
| GET | /plans/:id | PlanDto e futureSessions para revisão de impacto |
| PATCH | /plans/:id | `{version,title?,description?,startDate?,dueDate?,status?,expectedFutureSessions?}`; 200, incremento de versão |
| DELETE | /plans/:id?version=N | sem corpo; versão atual obrigatória na query; 200 `{deleted:true}` |
| PATCH | /projects/:projectId/plans/order | `{id,version,targetId,targetVersion,placement:before/after}`; 200 `{reordered:true}` |

PlanDto seleciona id, projectId, title, description, startDate/dueDate civis, position, status, createdAt, updatedAt e version; não expõe ownerId nem âncora/precisão internas do ORM. UUID inválido/payload desconhecido retorna 400; autenticação e Origin seguem o guard global; plano/projeto ausente ou alheio retorna 404. Não há transferência de plano entre projetos nesta etapa.

DELETE /plans/:id exclui definitivamente um plano sem tarefas vinculadas, arquivado ou não (aprovado em 26/12/2026, substitui a ausência de exclusão física prevista inicialmente para esta etapa). O servidor verifica proprietário, projeto, versão e existência de tarefas sob o lock transacional de Planning: 400 para UUID ou versão inválidos/ausentes, 404 para plano ausente ou alheio, 409 para versão obsoleta, projeto arquivado ou plano com tarefas vinculadas. Nenhuma tarefa é removida ou desvinculada; nesse caso a resposta traz `message: "PLAN_HAS_TASKS"` e o caminho é arquivar. As posições dos demais planos não são alteradas. A interface exige confirmação explícita com o nome do plano e a consequência da ação.

Validação reutiliza os campos comuns dos contratos de Projetos: título trim não vazio até 120, descrição até 10000 com vazio normalizado a null, fronteiras null/YYYY-MM/YYYY-MM-DD e período resultante válido, inclusive PATCH parcial. Omitir preserva o valor. Criação ACTIVE por padrão ou PLANNED; transições entre cinco estados são explícitas. A restrição de novo início passado específica de Projetos não foi estendida aos planos sem decisão de produto; datas civis históricas válidas continuam aceitas. Divergências com o período do pai não bloqueiam ou deslocam registros; o DTO consumidor de avisos permanece adiado por aprovação da mantenedora nesta etapa.

Decisões aprovadas na PLN-03: posição somente leitura (substitui a menção preliminar a position opcional na criação), criação/restauração no fim dos não arquivados; reordenação apenas entre planos não arquivados distintos do mesmo projeto, com ambas as versões atuais. Todas as posições efetivamente alteradas incrementam suas versões atomicamente. Empates legados ordenam por id. Filtro current exclui ARCHIVED; all e estados explícitos permitem consultar o histórico. Paginação não promete snapshot entre mutações; o consumidor deve recarregar após alterações.

Projeto arquivado permite consultas, mas bloqueia **todas** as mutações de seus planos com 409: criação, edição, mudança de estado, arquivamento/restauração, exclusão e ordenação. É necessário restaurar o projeto antes. Arquivar um plano com sessões SCHEDULED cujo término é futuro exige expectedFutureSessions igual à contagem atual (inclui sessões em andamento); ausência/divergência retorna 409. Contagem zero não exige confirmação, mas valor fornecido deve coincidir. Nenhum filho, versão de projeto ou sessão é alterado automaticamente.

Escritas de planos usam o mesmo lock transacional por proprietário de Projetos/Áreas; edição e exclusão também filtram id+ownerId+version em escrita atômica; a edição incrementa a versão. A serialização abrange criação/restauração/ordenação/exclusão de planos e arquivamento/exclusão do projeto; 409 para versão própria obsoleta, 404 para referências indisponíveis/alheias. O futuro escritor de sessões deverá participar da política transacional de confirmação de impacto quando for implementado; esta etapa apenas consulta sessões existentes.

### Tarefas, ocorrências e agregados — PLN-04 a PLN-09

Contrato de tarefa preserva actionPlanId opcional (Inbox), estimateMinutes inteiro positivo ou null, priority opcional independente, prazo civil. Checklist por ocorrência e ocorrência única single criada atomicamente com tarefa; DTOs e alterações de série definidos nas issues correspondentes. Estado, conclusão, reabertura/cancelamento e histórico são distintos de agenda. PLN-09 retorna agregado de estimativas conhecidas, contagem sem estimativa e restante por projeto/plano com intervalo explícito quando houver recorrência; métricas sem dados não inventam zero completo. Estimativas não são o tempo agendado/realizado. Não antecipar API de bloco de foco.

### Tarefas, checklist e ocorrência única — PLN-04

| Método | Rota /api/v1 | Contrato |
| --- | --- | --- |
| GET | /tasks | query `actionPlanId` obrigatório (UUID ou `null` para Inbox), state=active (padrão)/archived/all, limit 25/100 e cursor vinculado ao plano e ao filtro; 200 `{items,nextCursor}`, mais recentes primeiro |
| POST | /tasks | `{title,actionPlanId?,notes?,dueDate?,priority?,estimateMinutes?,checklist?,recurrence?}`; 201 com TaskDto (`recurrence` na seção PLN-06) |
| GET | /tasks/:id | TaskDto e `futureSessions` para revisão de impacto |
| PATCH | /tasks/:id | `{version,title?,notes?,dueDate?,priority?,estimateMinutes?,checklist?,archived?,expectedFutureSessions?}`; 200 com TaskDto, incremento de versão |

TaskDto: id, actionPlanId, title, notes, dueDate (YYYY-MM-DD ou null), priority, estimateMinutes, archivedAt, checklist (`[{id,label,position}]`), recurrence (regra ou null), occurrence (`{id,status,plannedDate,dueDate,completedAt,version,checklist}` da ocorrência `single`, ou null em tarefa recorrente), createdAt, updatedAt e version. Não expõe ownerId. Título até 120, notas até 10000, estimativa inteira positiva; checklist até 50 itens de 200 caracteres. Prazo aceita somente dia exato.

Criação grava tarefa, ocorrência `single` e checklist na mesma transação; falha reverte tudo. Editar preserva os identificadores. Alterar o prazo atualiza a ocorrência `single` enquanto TODO ou IN_PROGRESS; ocorrência concluída ou cancelada mantém o próprio prazo. No PATCH, `checklist` é a lista completa na ordem desejada: item com `id` é mantido, sem `id` é criado e ausente é removido; `id` de outra tarefa retorna 404. Item marcado em alguma ocorrência não pode ser removido: 409 com `message: "CHECKLIST_ITEM_HAS_HISTORY"`, sem alteração parcial.

Arquivar (`archived: true`) segue a política de Projetos e Planos: com sessões futuras ou em andamento exige `expectedFutureSessions` igual à contagem atual; ocorrência, checklist e sessões ficam intactos. `archived: false` restaura. Plano ou projeto arquivado permite consultas e bloqueia criação e alteração de suas tarefas com 409. Mudança de plano, recorrência, estado e marcação do checklist não são aceitos nestas rotas (400): estado e marcação usam `/occurrences` (PLN-05); os demais pertencem às issues PLN-06 a PLN-08. Escritas usam o lock transacional por proprietário de Planning e a versão da tarefa. O POST não deve ser repetido automaticamente; o cabeçalho `Idempotency-Key` do exemplo abaixo ainda não é aceito (ver TD-004).

### Estados e checklist por ocorrência — PLN-05

| Método | Rota /api/v1 | Entrada e resultado |
| --- | --- | --- |
| GET | /occurrences | query `actionPlanId` obrigatório (UUID ou `null` para Inbox), state=active (padrão)/archived/all, status=all (padrão)/TODO/IN_PROGRESS/DONE/CANCELLED, limit 25/100 e cursor vinculado a todos os filtros; 200 `{items,nextCursor}`, mais recentes primeiro |
| GET | /occurrences/:id | OccurrenceItemDto e `futureSessions` da própria ocorrência |
| PATCH | /occurrences/:id | `{version,status,expectedFutureSessions?}`; 200 com OccurrenceItemDto, incremento de versão |
| PATCH | /occurrences/:id/checklist/:itemId | `{version,isDone}`; 200 com OccurrenceItemDto, incremento da versão da ocorrência |

OccurrenceItemDto: id, status, plannedDate, dueDate, completedAt, version, checklist (`[{id,isDone}]`, um por item da tarefa) e `task`, com os campos de TaskDto exceto `occurrence`. `state` filtra o arquivamento da tarefa e `status` o estado da ocorrência; são independentes, e nenhum altera o outro.

| De | Para |
| --- | --- |
| TODO | IN_PROGRESS, DONE, CANCELLED |
| IN_PROGRESS | TODO, DONE, CANCELLED |
| DONE | TODO, IN_PROGRESS |
| CANCELLED | TODO |

Outra transição, inclusive repetir o estado, retorna 409 com `message: "INVALID_OCCURRENCE_TRANSITION"`. `completedAt` é definido pelo servidor ao concluir e limpo ao reabrir; enviá-lo retorna 400. Estado e linha de histórico são gravados na mesma transação. Concluir ou cancelar com sessões SCHEDULED de término futuro exige `expectedFutureSessions` igual à contagem atual (409 em ausência ou divergência); o campo não é aceito nas demais transições. Nenhuma sessão é cancelada ou alterada. A `version` é a da ocorrência, não a da tarefa. Tarefa, plano ou projeto arquivado permite consultas e bloqueia mudanças com 409; ocorrência alheia ou inexistente retorna 404. O histórico não é exposto por endpoint nesta entrega.

A marcação do checklist pertence à ocorrência e só é aceita em TODO ou IN_PROGRESS; concluída ou cancelada retorna 409 com `message: "OCCURRENCE_CLOSED"` e mantém as marcações. Item de outra tarefa retorna 404. Marcar todos os itens não conclui a ocorrência, e concluir não exige nem altera marcações.

### Tarefas recorrentes — PLN-06

`recurrence` em `POST /tasks`: `{frequency,interval?,weekdays?,monthDay?,startDate,endDate?,timezone}`.

| Campo | Regra |
| --- | --- |
| frequency | DAILY, WEEKLY ou MONTHLY |
| interval | inteiro de 1 a 365; padrão 1 |
| weekdays | dias ISO sem repetição, de 1 (segunda) a 7 (domingo); obrigatório em WEEKLY e recusado nas demais |
| monthDay | 1 a 31; obrigatório em MONTHLY e recusado nas demais; mês sem o dia é pulado |
| startDate | dia exato, não anterior a hoje no fuso da regra; não precisa coincidir com uma data da série |
| endDate | dia exato inclusivo ou null; não anterior ao início |
| timezone | nome IANA; deslocamento fixo como `-03:00` é recusado |

Tarefa, regra, checklist e ocorrências são gravados na mesma transação. `recurrence` com `dueDate` retorna 400, assim como `dueDate` não nulo no PATCH de tarefa recorrente e `recurrence` em qualquer PATCH. Regra que nunca gera uma data retorna 400 com `message: "RECURRENCE_WITHOUT_DATES"`. A resposta traz `recurrence` com os campos da regra e `occurrence: null`.

Cada ocorrência recorrente tem `plannedDate` igual a `dueDate`. A primeira página de `GET /occurrences`, exceto com `state=archived`, gera antes as datas que faltam no plano ou na Inbox consultada: no máximo 100 regras, 400 datas por regra e 1000 datas por leitura; o restante continua na próxima. Sem datas faltando, a leitura não abre transação de escrita. A repetição é segura pelo lock por proprietário e pela chave única.

Com `status` all, TODO ou IN_PROGRESS, a lista traz uma ocorrência por tarefa: a aberta mais antiga que atende ao filtro ou, sem nenhuma aberta, a mais recente. Com DONE ou CANCELLED, traz todas as datas. A ordem é a criação da tarefa, da mais recente para a mais antiga, e depois a data, da mais recente para a mais antiga.

Todas as datas continuam acessíveis individualmente: `GET /occurrences/:id` inclui `previous` e `next` (`{id,plannedDate}` ou null; ambos null em tarefa única), e as rotas de estado e checklist aceitam qualquer uma delas. A consulta por intervalo pertence à issue que a consumir, como o calendário.

## Exemplo — criar tarefa

`POST /api/v1/tasks` com `Idempotency-Key` em operações de criação sensíveis a repetição. `Idempotency-Key` é direção futura e depende da TD-004.

```json
{
  "actionPlanId": "9bca6cf3-e1e2-4fe2-8e25-2714425cbeaa",
  "title": "Praticar conversação",
  "estimateMinutes": 40,
  "priority": "MEDIUM",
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

PATCH de Planning utiliza `version` esperada no payload e conflito retorna 409 conforme a seção PLN-00; demais módulos ainda devem refinar seus contratos. Repetição de chave idempotente com mesmo corpo retorna resultado anterior; corpo divergente retorna 409. Operações destrutivas com impacto em sessões devem exigir confirmação e listar impacto antes de aplicar.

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

### Metadados de dispositivos — extensão de GET /api/v1/auth/sessions

Cada sessão do proprietário autenticado inclui `createdAt`, `expiresAt`, `isCurrent`, `browser`, `operatingSystem`, `device` (desktop/mobile/tablet ou null), `location` (null enquanto não houver fonte aprovada) e `localEnvironment` (booleano de configuração do ambiente, não localização do usuário). Nomes de navegador e sistema podem ser null. Metadados são informativos, derivados da sessão cifrada já existente; não se devolvem token, ciphertext, IP ou user-agent bruto. Nenhum dado geográfico é inferido do fuso ou endereço local. Ver #26 para evolução de localização aproximada e atividade.

### Magic link — substituição e consumo

POST /api/v1/auth/email/request e POST /api/v1/auth/link/email preservam as respostas genéricas e limites. A emissão autorizada substitui atomicamente a autorização anterior do mesmo e-mail e finalidade. POST /api/v1/auth/email/confirm consome a autorização correspondente ao token e finalidade antes da verificação Better Auth; token substituído, expirado, reutilizado ou incompatível retorna 401 genérico. Vinculação exige sessão recente do proprietário. O link de vinculação inclui purpose=link no fragmento para orientar a interface, não como prova de autorização. Links anteriores à migração não são aceitos. Nenhum contrato de sessão foi alterado.

### Ciclo de vida da conta — GET /api/v1/me

O perfil autenticado inclui createdAt e os campos nullable firstLoginAt, lastLoginAt e onboardingCompletedAt. As datas são serializadas em ISO 8601. Os campos de login representam a criação de sessões de entrada, não atividade de navegação. Não há endpoint de conclusão de onboarding até que sua jornada seja implementada. Não são expostos dados de outros usuários. O sucesso de POST /api/v1/auth/email/confirm para login libera apenas o limite do endereço confirmado; o limite por origem permanece.


#### Implementação de Projetos — PLN-02

GET /projects aceita `area=all|none|UUID`, `status=current|all|PLANNED|ACTIVE|PAUSED|COMPLETED|ARCHIVED` (current exclui arquivados), `limit` 25 por padrão, até 100, e cursor opaco vinculado aos filtros; ordem criada mais recente primeiro, desempate por id. Filtro por área alheia/inexistente: 404. GET /projects/:id preserva id, title e status e expande DTO com areaId, area (id/name/color/archivedAt), objective, description, color, effectiveColor, priority, startDate/dueDate civis como YYYY-MM ou YYYY-MM-DD ou null, timestamps e version. O detalhe ainda retorna `linkedPlans` (quantidade de planos vinculados, inclusive arquivados) e `futureSessions` (sessões SCHEDULED com término posterior ao instante de consulta). Nenhum ownerId de cliente. Título máximo 120, objetivo 2000, descrição 10000; strings vazias opcionais normalizadas a null; cor HEX normalizada. Prioridades legadas desconhecidas são devolvidas sem alteração, não aceitas em novas escritas. Na criação e na mudança de início previsto, rejeitar dia anterior a hoje ou mês anterior ao atual (400), no fuso IANA do proprietário; o mês atual permanece válido como aproximação. Data de início histórica inalterada pode ser mantida em PATCH, mesmo se o projeto já começou. PATCH exige version, ao menos um campo alterável; valida o período resultante ao alterar datas; sem mudança automática de status. Criação PLANNED/ACTIVE, default ACTIVE. Antes de arquivar projeto com sessões futuras/em andamento, o cliente deve rever a contagem atual e enviar `expectedFutureSessions`; ausência ou divergência causa 409. Nenhuma sessão ou filho é cancelado/modificado. Restauração com status explícito. Nenhuma métrica inventada.

DELETE /projects/:id recebe `{version, confirmation}` e retorna 200 com `{id}`. A confirmação é uma string vazia para projeto sem planos ou o título exato para projeto com planos. O servidor verifica proprietário, versão e existência de planos sob lock transacional; 404 para projeto ausente/alheio, 409 para versão ou confirmação incompatível, 400 para payload inválido. A interface apresenta confirmação explícita, exige digitação do título quando há planos e oferece ações por menu em cards, lista e detalhe. A exclusão definitiva remove registros locais vinculados (mapeamentos de eventos, sessões, estados de checklist, itens, regras de recorrência, transições de ocorrência, ocorrências, tarefas e planos) antes do projeto, em uma única transação. Falha reverte a operação inteira. Áreas e tarefas Inbox não vinculadas permanecem intactas. A exclusão de eventos externos e o tratamento de OutboxEvent ainda não estão implementados; devem ser resolvidos antes de habilitar sincronização real. Testes de contrato, integração e rollback foram adicionados; aprovação depende dos checks e homologação.
