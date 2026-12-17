# 06 — Google Calendar Integration

Estado: desenho técnico proposto; requer prova de conceito com conta de teste, OAuth configurado e validação de escopos.

## Responsabilidade e consentimento

Cherry é fonte de verdade para projetos, tarefas, status, prazos e regras de recorrência. Google representa sessões agendadas e disponibilidade externa. Criar calendário dedicado “Cherry” mediante autorização; nunca modificar outros calendários. Selecionar calendários de disponibilidade e consultar apenas períodos ocupados quando possível, sem importar títulos ou descrições de compromissos pessoais.

## OAuth 2.0

Fluxo de autorização de servidor, com `state` imprevisível, vinculado à sessão, uso único e validade curta; PKCE quando suportado pela biblioteca escolhida. Solicitar acesso offline para sincronização consentida; armazenar refresh token criptografado, renovar access tokens no backend e não enviá-los ao navegador. Se refresh token não vier em autorização subsequente, não sobrescrever token válido por vazio.

Escopos candidatos: `https://www.googleapis.com/auth/calendar.app.created` para agendas secundárias criadas pelo app; `https://www.googleapis.com/auth/calendar.events.freebusy` para disponibilidade; `https://www.googleapis.com/auth/calendar.calendarlist.readonly` para seleção de agendas, se necessário. Validar combinação e permissões efetivas de `calendars.insert`, eventos, watch e freeBusy na POC. Evitar escopo completo como padrão. Confirmar classificação e verificação OAuth exigidas antes de disponibilização pública.

## Mapeamento

Cada sessão agendada gera um evento independente no MVP (não usar RRULE Google como fonte das recorrências Cherry). Mapear título da tarefa, intervalo, timezone e lembrete opcional; descrição mínima e link para Cherry, se desejado. Não enviar notas privadas por padrão. Usar `extendedProperties.private` com identificador opaco da sessão para reconciliação.

Usar ID de evento determinístico compatível com restrições Google (por exemplo UUID sem hífens, prefixado por letra compatível) e manter mapeamento externo. Repetir criação após timeout deve consultar o ID e reconciliar em caso de existência, evitando eventos duplicados. Testar colisões e erros de permissão.

## Fluxo de sincronização

```mermaid
sequenceDiagram
  participant C as Cherry API
  participant D as PostgreSQL/Outbox
  participant W as Worker
  participant G as Google Calendar
  C->>D: Salvar sessão + operação na mesma transação
  C-->>C: Responder PENDING
  W->>D: Obter operação pendente
  W->>G: Criar/alterar/remover evento
  G-->>W: Resultado e versão externa
  W->>D: Persistir mapping e status
  G-->>C: Notificação de alteração
  C->>D: Enfileirar reconciliação
  W->>G: Buscar mudanças incrementais
  W->>D: Aplicar alterações ou registrar conflito
```

Sincronização inicial percorre todas as páginas necessárias do calendário dedicado. Persistir `nextSyncToken` apenas após última página processada com sucesso. Nas consultas incrementais, respeitar parâmetros compatíveis com o token; não misturar filtros de data incompatíveis. Resposta 410 invalida cursor: reconstruir cache/mapeamento externo com sincronização integral sem apagar tarefas ou sessões de origem local.

Webhook HTTPS via `events.watch`: guardar channel ID, resource ID, token aleatório e expiração; validar headers contra registro do canal, responder rapidamente e enfileirar consulta incremental. A notificação sinaliza mudança, não contém dados completos do evento. Renovar canais antes do vencimento; aceitar sobreposição/deduplicar; polling periódico de segurança para notificações perdidas. Não usar número de mensagem como ordenação global.

## Política de mudanças (proposta)

| Situação | Resolução |
|---|---|
| Mudança de horário apenas na Cherry | Enviar horário local atualizado |
| Mudança de horário apenas no Google | Importar horário se válido; conflito com outra sessão local gera revisão |
| Mudança simultânea de horário | Preservar versões local/externa e solicitar resolução |
| Evento Google removido | Se não houve edição local concorrente, cancelar sessão vinculada e manter ocorrência; senão, conflito |
| Título editado no Google | Não renomear tarefa; manter título externo até nova edição local explícita de título; conflito de título pode ser sinalizado |
| Evento externo criado manualmente no calendário Cherry | Tratar como disponibilidade externa, sem criar tarefa automaticamente |
| Sessão cancelada na Cherry | Remover evento vinculado; preservar histórico interno |
| Conexão revogada | Suspender jobs, exibir reconexão necessária; manter dados locais |
| Reconexão | Verificar conta/calendário, reconciliar mappings e eventos existentes antes de reenviar |

Comparar versão local e etag/snapshot externo desde última base comum; evitar loops originados pelas próprias escritas. Escritas condicionais quando suportadas. Não aplicar last-write-wins cego. Concorrência por sessão, leases de worker e chave idempotente por agregado/versão.

## Disponibilidade e recuperação

FreeBusy consulta intervalos ocupados de agendas selecionadas. Combinar com sessões locais e janelas configuradas, excluindo a própria sessão ao reagendar. Se consulta falhar ou estiver desatualizada, mostrar disponibilidade desconhecida; nunca afirmar ausência de conflito. Entre checagem e escrita pode haver corrida: revalidar no envio e sinalizar conflitos posteriores. Google Agenda não oferece reserva atômica com o banco local.

429/5xx e motivos de rate limit: retry exponencial com jitter e Retry-After quando presente. 401: renovar uma vez, depois solicitar reconexão. 403: distinguir quota de falta de acesso. 404 de evento: reconciliar ausência. 409 de criação: verificar ID. 412: recuperar versão e avaliar conflito. Jobs definitivamente falhos ficam visíveis e reprocessáveis.

Desconectar: interromper jobs/canais, revogar token conforme fluxo Google, apagar credenciais; manter eventos por padrão. Oferecer limpeza explícita antes de revogar (se houver acesso). Exclusão de conta não deve prometer remoção externa após revogação.

## Referências oficiais verificadas em 16/12/2026

- Escopos: https://developers.google.com/workspace/calendar/api/auth
- Sync: https://developers.google.com/workspace/calendar/api/guides/sync
- Push: https://developers.google.com/workspace/calendar/api/guides/push
- Recorrência: https://developers.google.com/workspace/calendar/api/guides/recurringevents
- Disponibilidade: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query
- Inserção de evento: https://developers.google.com/workspace/calendar/api/v3/reference/events/insert
- Erros: https://developers.google.com/workspace/calendar/api/guides/errors

## Independência da autenticação Cherry

O login Google OIDC ou magic link não autoriza Calendar. Usuário autenticado inicia consentimento separado e pode escolher outra conta Google. Validar state e vínculo à sessão/usuário; nunca usar tokens Calendar para login. Desconexão revoga acesso da integração e preserva a sessão e os dados Cherry. Na POC, verificar escopos mínimos e comportamento de revogação (incluindo impacto de grants compartilhados); isolar clientes/projetos se necessário para evitar efeitos cruzados. Ver [ADR-009](adr/009-authentication.md).

## Execução local — FND-07 (#8)

A POC é experimental, desabilitada por padrão e restrita a AUTH_ORIGIN de loopback. Não é a conexão persistente do MVP. Usa os dois escopos candidatos calendar.app.created e calendar.events.freebusy; não solicita calendar completo, lista de calendários, perfil ou e-mail. O calendário de teste é criado por execução, com nome Cherry POC - identificador aleatório, timezone UTC, evento fictício sem convidados/lembretes e nenhum conteúdo do usuário. A consulta freeBusy se restringe à agenda recém-criada. O teste verifica o evento atualizado com GET, consulta disponibilidade, exclui o evento e tenta remover a agenda em finally. A resposta de criação é usada como único alvo de escrita, nunca um ID fornecido pelo navegador. Se houver falha de criação com resultado desconhecido ou de remoção, a interface orienta a limpeza manual. Nenhuma operação em agendas preexistentes.

### Configuração e execução

1. No [Google Cloud Console](https://console.cloud.google.com/), crie **outro projeto**, exclusivo da integração Calendar de teste (não apenas outro cliente no projeto de login). Habilite Google Calendar API.
2. Configure Google Auth Platform em modo Testing, adicione a conta Google de teste em Audience/Test users, e configure os dois escopos acima em Data Access. Crie OAuth Client do tipo Web application.
3. Cadastre a redirect URI exata: `http://127.0.0.1:5173/api/v1/calendar/poc/callback` (ou localhost se AUTH_ORIGIN usar localhost). Não altere a redirect URI do login existente. Não é necessário cadastrar origem JavaScript para este fluxo server-side.
4. No .env local da raiz (não versionar nem compartilhar valores): CALENDAR_POC_ENABLED=true, CALENDAR_POC_CLIENT_ID e CALENDAR_POC_CLIENT_SECRET do novo projeto. Manter GOOGLE_CLIENT_ID/SECRET e AUTH_SECRET atuais. Reinicie a API; entre na Cherry e clique em Autorizar e executar teste na seção Google Calendar em até cinco minutos do login.
5. Escolha somente a conta Google de teste. Autorize os dois escopos. O callback troca o código, confirma o refresh token, renova o acesso, executa a POC e retorna à conta Cherry. Confira o resultado no painel. Em caso de cancelamento, a sessão Cherry permanece ativa. Em caso de falha, não interpretar como disponibilidade livre; verificar configuração, API habilitada, usuário de teste e permissões. Se a limpeza não for confirmada, remover manualmente as agendas Cherry POC da conta de teste.
6. Para repetir/reconectar, inicie novo consentimento explícito. Para remover o grant, use [Conexões da Conta Google](https://myaccount.google.com/connections), no projeto Calendar separado; verificar que o login Cherry permanece funcionando. Desabilite CALENDAR_POC_ENABLED ao terminar. Não revogar automaticamente grants de um projeto compartilhado: o Google pode revogar todos os escopos concedidos ao projeto, inclusive de outros clientes.

### Segurança e limites

POST start exige sessão recente e Origin exata; state aleatório e PKCE S256, validade de cinco minutos, armazenados no AuthStore existente (cifrado/HMAC), escopo do usuário e sessão. Callback exige a mesma sessão válida e consome state atomicamente; outra sessão não consegue consumir o state. Três inícios por sessão a cada dez minutos. Resultado sanitizado por sessão durante dez minutos. Sem tokens no navegador, arquivos, banco, logs ou DTOs; refresh/access token existem somente em memória durante a prova. Sem persistência de GoogleConnection, jobs, seleção de agendas, watch, sync ou revogação automática. Persistência de credenciais cifradas, rotação, reconciliação de conta/calendário, seleção de agendas e revogação integrada são trabalho futuro, não comprovados aqui. Não confundir login Google com consentimento Calendar. O código exige IDs de clientes distintos; a separação de projetos precisa ser conferida manualmente no Console.

### Evidências e pendências

Testes controlados verificam escopos e PKCE, troca/refresh, CRUD, freeBusy, erros de permissão/consulta/limpeza; integração HTTP verifica configuração, autenticação, CSRF, state cross-user e replay. Executar pnpm check e pnpm test:database com CHERRY_BROWSER_TESTS=1. A validação real, revogação independente e reconexão foram aprovadas pela mantenedora no PR #28; classificação/verificação pública dos escopos segue pendente.

O log da API registra apenas a etapa fixa em caso de falha (authorization-code, granted-scopes, refresh-token, calendar-create, event-create, event-update, freebusy, event-delete, calendar-cleanup); nunca registrar o erro bruto do provedor, código OAuth, tokens, IDs de calendário ou payloads. Isso permite diagnosticar a execução local sem expor credenciais.

## POC de sincronização — FND-08 (#9)

A mesma seção experimental de Calendar executa primeiro a prova FND-07 e depois uma sequência FND-08, em uma única agenda descartável. Não exige novas credenciais, escopos, tabelas ou migrations. A autorização mantém PKCE, state de uso único, sessão recente e limite de três inícios por sessão em dez minutos. O namespace do resultado foi alterado para impedir que um resultado antigo da FND-07 seja interpretado como prova de sincronização.

### Cenários executados na conta de teste

1. Criar dois eventos fictícios com UUIDs de sessão opacos. O ID externo é a letra c seguida pelo UUID sem hífens, compatível com o alfabeto base32hex permitido. A propriedade privada cherrySessionId confirma o vínculo. Repetir a criação do primeiro evento com o mesmo ID. Em caso de 409, falha de rede ou 5xx, consultar esse ID e aceitar apenas se pertencer à sessão esperada. Não criar outro ID nem sobrescrever uma identidade divergente.
2. Executar full sync de events.list com showDeleted=true e maxResults=1 para exercitar paginação. Consumir todas as páginas e aceitar nextSyncToken somente na última; verificar exatamente dois eventos ativos.
3. Simular uma alteração externa com PATCH condicional usando o ETag atual e excluir o segundo evento. Executar sync incremental com o cursor anterior, mantendo os parâmetros de listagem. Verificar novo ETag do primeiro evento e remoção do segundo por tombstone cancelled. A alteração é produzida pelo backend contra o Google real, não por edição manual na interface Calendar.
4. Tentar modificar o primeiro evento com o ETag antigo usando If-Match. Exigir resposta 412, tratar como conflito e não sobrescrever automaticamente.
5. Injetar **um erro 410 controlado** no limite da chamada incremental, pois a expiração real de cursor não é controlável. A recuperação executa full sync no Google real, verifica a projeção reconstruída e preserva os dois identificadores locais fictícios. Não afirmar que o Google retornou 410 nesta execução.
6. Excluir o evento restante e a agenda descartável. A interface só informa sucesso se todas as etapas e a limpeza forem bem-sucedidas; se a limpeza falhar, orientar remoção manual. A POC não modifica projetos, tarefas ou sessões de planejamento reais.

### Falhas e conflitos

A projeção externa é reconstruída em memória e o cursor só avança após todas as páginas; falha intermediária mantém o snapshot anterior intacto. Limite de 50 páginas e detecção de cursor de paginação repetido impedem loops. O limite é exclusivo da POC (duas entradas sintéticas); não transportar essa restrição arbitrária para a implementação definitiva. Um 410 em sync incremental permite uma reconstrução integral; falhas na reconstrução propagam erro. Outros erros, inclusive 403, 429 e 5xx na leitura, não são tratados como cursor inválido. A POC não implementa backoff/worker permanente; falhas são exibidas e podem ser repetidas com novo consentimento. Em produção, aplicar a política de retries e conflitos acima, persistir projeção e cursor atomicamente no PostgreSQL, coordenar concorrência de workers e reconciliar por sessão/versão sem apagar origem local. A operação de teste com ETag comprova a precondição HTTP, não a resolução de conflitos de negócio.

### Validação

Executar pnpm format, pnpm check e pnpm test:database com CHERRY_BROWSER_TESTS=1. Testes controlados cobrem múltiplas páginas, atualização e tombstone, 410, falha intermediária, 403, loop de paginação, resposta perdida/409, colisão de identidade e 412; também exercitam a sequência integrada contra provider controlado. Depois entrar novamente na Cherry, executar a POC com a mesma conta de teste e conferir a mensagem ampliada. Verificar ausência de agendas Cherry POC residuais. Resultado real aprovado em 17/12/2026; a mantenedora autorizou o merge após solicitação de confirmação dos checks locais. Logs completos não compartilhados; validação independente de CI será realizada em FND-09. Não há armazenamento persistente de cursores/tokens nem sincronização em segundo plano nesta prova. Ver [ADR-013](adr/013-calendar-sync.md).
