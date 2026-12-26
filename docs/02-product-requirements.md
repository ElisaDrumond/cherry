# 02 — Product Requirements Document (PRD)

Estado: requisitos de Planning refinados e aprovados na PLN-00 (#37); demais fases permanecem propostas para refinamento · P0 = MVP; P1 = pós-MVP; P2 = posterior. Aprovação funcional não equivale a implementação.

## Requisitos funcionais e critérios de aceitação

| ID | Prioridade | Requisito | Aceitação mínima |
|---|---|---|---|
| RF-01 | P0 | Conta e sessão | Google (OIDC) ou e-mail por magic link; acesso isolado, sessão revogável; Calendar opcional |
| RF-02 | P0 | Áreas e projetos | Criar, editar, arquivar/restaurar, listar e filtrar por área/status; excluir área sem projetos vinculados mediante confirmação; área opcional, cor e objetivo configuráveis; início/término previstos flexíveis |
| RF-03 | P0 | Planos de ação | Criar, ordenar, editar e arquivar/restaurar planos associados a um projeto; excluir plano sem tarefas vinculadas mediante confirmação; períodos próprios |
| RF-04 | P0 | Tarefas e subtarefas | Criar atividade em plano ou Inbox, com título, prioridade/estimativa/prazo opcionais; checklist simples |
| RF-05 | P0 | Recorrência | Criar ocorrências diárias, semanais e mensais, sem duplicação após reprocessamento |
| RF-06 | P0 | Inbox | Capturar tarefa sem projeto; mover para um plano sem perder dados |
| RF-07 | P0 | Execução | Agendar uma ocorrência, reagendar e remover sessão sem apagar a tarefa |
| RF-08 | P0 | Meu Dia | Exibir sessões do dia, tarefas vencidas e tarefas previstas para o dia, no fuso do usuário |
| RF-09 | P0 | Calendário | Visões anual, trimestral, mensal, semanal e diária; filtros por projeto; mover sessão e confirmar mudanças |
| RF-10 | P0 | Conexão Google | Autorizar, desconectar, consultar disponibilidade e criar calendário dedicado |
| RF-11 | P0 | Sincronização | Criar/atualizar/remover eventos Cherry; detectar alterações externas; exibir falhas e conflitos |
| RF-12 | P0 | Disponibilidade | Configurar janelas, pausas e descanso; sinalizar choque antes de agendar |
| RF-13 | P0 | Progresso básico | Concluir ocorrência independentemente do horário; progresso e estimado/restante agregados por plano/projeto, com intervalo explícito para recorrências |
| RF-14 | P0 | Notificações básicas | Configurar lembrete no evento Google quando conectado; não duplicar avisos; mostrar pendências na interface |
| RF-15 | P1 | Insights | Revisões semanais/mensais, tempo planejado e realizado, histórico e filtros |
| RF-16 | P1 | IA | Propor projetos, planos, recorrências e sessões em rascunho; aplicar apenas com aprovação |
| RF-17 | P1 | Experiência | Templates, PWA instalável, modo escuro, exportação e personalização |
| RF-18 | P2 | Comercial | Onboarding, assinatura, limites de uso e faturamento |
| RF-20 | P0 | Identidades e recuperação | Vincular métodos de login somente com prova de controle e reautenticação; impedir duplicatas e desvinculação do último método; recuperar acesso sem senha |
| RF-19 | P0 | Privacidade | Exportação dos dados pessoais e solicitação de exclusão; revogação de integração |

Lista/Kanban de tarefas e cards/lista de projetos na fase Planning. Dependências entre tarefas ficam para refinamento (não são condição de MVP). A timeline anual é de Execution e pode representar períodos de projetos sem renderizar todas as ocorrências do ano.

## Planning — baseline funcional aprovada (PLN-00)

- Área opcional agrupa projetos; nome obrigatório, cor opcional. Projetos sem área são válidos. A captura rápida na Inbox não exige projeto ou plano. A nomenclatura visível permanece Plano de ação (ActionPlan), decomposição de um objetivo maior em tarefas; checklist opcional não cria uma camada de projeto.
- Projeto: título obrigatório; área, objetivo, descrição, cor, prioridade e períodos de início/término opcionais. A cor própria prevalece; sem cor, usar a cor da área, ou marcador neutro se ausente. Planos têm título, projeto, posição, descrição e períodos próprios; tarefas têm título, notas, prazo, estimativa e prioridade opcionais exceto título. Prioridade alta/média/baixa ou não definida, independente para projeto e tarefa.
- Projetos e planos têm Planejado, Ativo, Pausado, Concluído e Arquivado. Início/reinício, reabertura, conclusão e arquivamento/restauração explícitos; data alcançada ou conclusão de tarefas não muda status automaticamente. Pausar não apaga dados. Projetos futuros ficam distinguíveis das atividades atuais. Arquivar área conserva seus vínculos, mas impede novas atribuições até restaurá-la. Arquivar não é excluir. Áreas sem projetos vinculados e planos sem tarefas vinculadas podem ser excluídos definitivamente após confirmação explícita.
- Início/término previstos de projetos e planos podem ser dia exato ou período aproximado, como mês/ano; nunca mostrar dia fictício como escolhido. Pode haver projeto sem prazo. Divergência de períodos entre pai/filho ou carga estimada versus disponibilidade é alerta, quando houver evidência, não impedimento. Corrigir dados intrinsecamente inválidos e negar acesso alheio continuam obrigatórios. Não mover datas ou cancelar sessões silenciosamente; replanejamento conjunto exige confirmação.
- Estimativa opcional em minutos na tarefa, inclusive abaixo de 30 min; agregados estimado/restante calculados, sem duplicar valores persistidos. Sinalizar ausência de estimativa; recorrência exige intervalo explícito, sem totais infinitos. Não inferir tempo realizado de conclusão ou de sessão passada.
- Execution deve avaliar blocos de foco de no mínimo 30 min agrupando atividades pequenas (inclusive de projetos diferentes), com soma/capacidade, alertas de excesso, ordenação e conclusão individual; avaliar evento único no Google e modelo de relações nessa fase. Tempo agendado e realizado não fazem parte do agregado de estimativas de Planning; sugestões de agrupamento pela Cleo somente em Intelligence, com aprovação. Não implementar bloco antecipadamente.

## Regras transversais

- Nenhuma alteração externa acontece sem intenção explícita do usuário ou política já consentida.
- Usuário pode entrar por e-mail sem conta Google; entrar com Google não concede acesso ao calendário. Uma conta Google de calendário pode ser diferente da identidade de login. Falha externa não invalida alteração local.
- Datas sem hora são datas locais; sessões possuem instantes e timezone IANA.
- Cancelamento e conclusão são distintos; arquivamento não apaga histórico.
- A sessão passada não conclui uma ocorrência.
- Caso existam sessões futuras ao arquivar projeto ou cancelar tarefa, mostrar impacto e pedir confirmação antes de cancelá-las.

## Requisitos não funcionais (metas propostas)

| ID | Meta |
|---|---|
| RNF-01 | Autorização por proprietário em todo endpoint; cobertura de acesso cruzado |
| RNF-02 | HTTPS, segredos externos ao código e tokens Google criptografados |
| RNF-03 | WCAG 2.2 AA como objetivo; validar contraste, teclado e leitor de tela |
| RNF-04 | API p95 ≤ 500 ms para operações internas comuns sob carga de referência a definir; excluir dependências externas e medir separadamente |
| RNF-05 | Sincronização eventual, reprocessamento idempotente e estado observável |
| RNF-06 | Responsividade a partir de 320 px; testes mobile e desktop |
| RNF-07 | Backup automatizado e teste de restauração; metas RPO/RTO a aprovar |
| RNF-08 | Logs estruturados sem credenciais ou conteúdo privado |

## Cenários principais

**Agendar:** Dado que a ocorrência está aberta, quando usuário confirma intervalo livre, então sessão é salva e aparece localmente; se conectado, sincronização fica pendente até confirmação externa.

**Repetir:** Dada tarefa semanal, quando duas execuções do gerador processam o mesmo período, então existe uma única ocorrência por chave de recorrência.

**Concluir:** Dada sessão já encerrada, quando nenhum status é marcado, a ocorrência continua aberta; quando usuário conclui, registra-se data de conclusão.

**Conflito:** Dada sessão alterada local e externamente desde última versão comum, quando sincronização detecta divergência, preserva as versões e solicita escolha.

**Desconectar:** Dada conexão ativa, quando usuário revoga acesso, trabalho local continua, jobs externos param e tokens são removidos; eventos existentes são mantidos por padrão.

## Autenticação e entrada

Google e magic link são P0 na Foundation. Apple é evolução futura; Microsoft somente se houver demanda. Não armazenar senhas próprias. Tela de entrada com Google conforme branding oficial e e-mail; termos e política de privacidade acessíveis. Magic link de uso único e expiração curta; resposta genérica ao solicitar e-mail. Login, revogação de sessão, vinculação e exclusão de conta devem funcionar independentemente do calendário. Cleo é a identidade da IA (RF-16); não exige rosto nem áudio. Ver [ADR-009](adr/009-authentication.md) e [guia da Cleo](13-cleo-voice.md).
