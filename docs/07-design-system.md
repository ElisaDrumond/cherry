# 07 — Design System · Cherry Studio

Estado: baseline visual e assets vetoriais aprovados pela mantenedora em 16/12/2026; tokens abaixo são referência para implementação e validação técnica.

## Marca

- Nome: Cherry. Wordmark: `cherry.` em minúsculas; monograma `c.`
- The Art of Planning. Grandes planos. Pequenos passos.
- Personalidade editorial, sofisticada, contemporânea, intencional e acolhedora.
- Grids editoriais, contrastes de escala tipográfica, linhas finas e formas geométricas. Evitar ícone literal de cereja como símbolo principal, excesso de sombras e gradientes.

## Paleta

| Token | Nome | Hex | Uso |
|---|---|---|---|
| brand-900 | Black Cherry | #451322 | Marca, fundo de navegação |
| brand-700 | Morello | #861F38 | Ação primária, títulos |
| brand-500 | Cherry Red | #BC344A | Destaques |
| brand-200 | Dusty Rose | #D9B9BD | Seleções e detalhes |
| surface-200 | Paper | #E9E1D8 | Superfície secundária |
| surface-100 | Porcelain | #FAF8F5 | Fundo principal |
| text-primary | Ink | #242021 | Texto principal |

Proporção conceitual: 60% Porcelain, 20% Paper, 10% Black Cherry, 5% Dusty Rose, 5% Cherry Red. Morello e Ink aplicados conforme função; porcentagens não são regras rígidas.

Cores personalizáveis de projetos: `#861F38`, `#C98E9B`, `#CB9165`, `#D4BB76`, `#819783`, `#709B9E`, `#8E93AD`, `#A88DAF`. Usar como marcador acompanhado de nome/ícone, não necessariamente como fundo de texto.

Status: neutro `#E9E1D8`/`#5B514D`; andamento `#F0E1BF`/`#795A24`; concluída `#DCE8DA`/`#3C6541`; atrasada `#F2D8DB`/`#861F38`. Validar contraste de todos os estados com WCAG AA, inclusive foco, hover e desabilitado. Não depender exclusivamente de cor.

## Tipografia

Bodoni Moda para títulos e identidade; Manrope para interface; IBM Plex Mono para datas e numerações. Fontes e fallback devem ser testados em português, em telas pequenas e com zoom. Preferir carregar apenas pesos necessários; verificar licenças e estratégia de hospedagem.

| Token | Tamanho / altura de linha sugeridos |
|---|---|
| display | 48/54 desktop; 28/34 mobile |
| heading-1 | 34/42 desktop; 28/35 até 760px |
| heading-2 | 26/32 |
| heading-3 | 20/28 |
| body | 16/24 |
| body-small | 14/20 |
| metadata | 12/18 |

## Componentes e layout

Grid de 4px; espaçamentos 4, 8, 12, 16, 24, 32, 48, 64. Radius 4–8px; bordas 1px; sombras ausentes ou discretas. Ícones em traço desenhados no próprio projeto (`shared/ui/Icon.tsx`), decorativos e sempre acompanhados de texto ou nome acessível. Transições 150–250ms, respeitando `prefers-reduced-motion`. Desktop: grid de 12 colunas; mobile: coluna única ou composição adaptável; navegação responsiva. Controles de 36px com mouse e de 44px em toque ou até 760px de largura. Larguras de quebra: 1240, 980 e 760px.

Catálogo inicial: Button, IconButton, Input, Select, DatePicker, TimePicker, Dialog, Drawer, Tabs, StatusLabel, ProjectCard, ProgressBar, TaskRow, CalendarEvent, EmptyState, Toast, Skeleton, SyncIndicator. Todos devem prever estados default, hover, focus, disabled, loading e erro quando aplicáveis.

Navegação autenticada: Projetos é a entrada inicial. No desktop, o menu lateral traz Inbox, Projetos, Áreas, os projetos ativos por área e a conta; até 760px, uma barra inferior traz Inbox, Projetos, Áreas e Conta. A navegação troca a tela no cliente sem recarregar o documento. Indicar o item atual. Feedback de sucesso usa o Snackbar existente, com fechamento manual e automático em 6 segundos (pausa em foco/hover). Erros que exigem correção permanecem junto ao conteúdo.

## Telas prioritárias

1. Visão geral: saudação, próximas ações, projetos ativos, progresso contextual.
2. Projetos: cards/lista e filtros de área/status; detalhe com planos de ação e tarefas (lista/Kanban de tarefas em Planning).
3. Meu Dia: tarefas previstas, sessões e pendências; concluir e reagendar.
4. Agenda: visualizações e filtros, distinção entre sessão Cherry e ocupado externo.
5. Mapa do ano: trimestres, timeline, marcos e prioridades.
6. Configurações: conexão Google, disponibilidade, fuso, privacidade.
7. Revisão semanal (Insights): The Weekly Edition.
8. Assistente de IA (Intelligence): proposta editável e aprovação.

## Tom de voz

Incentivar sem pressionar. “Seu plano precisa de alguns ajustes” em vez de “Você falhou”. Erros técnicos devem ser claros e acionáveis: “A sessão foi salva na Cherry, mas ainda não foi sincronizada. Tente novamente.” Não usar slogans no lugar de informações de status.

## Handoff

Criar tokens em CSS custom properties/Tailwind, catálogo de componentes e protótipos com estados vazios, carregamento e falha. Testar acessibilidade e responsividade antes de aprovar componentes. Os assets vetoriais aprovados estão em [brand](brand/README.md); validar contraste e legibilidade na integração. Não há arquivo Figma nem fontes incorporadas aos SVGs.

## Entrada e assistente

Tela de login editorial com botão Google conforme [diretrizes oficiais](https://developers.google.com/identity/branding-guidelines), alternativa por magic link e estados de envio/expiração/erro. Não antecipar Apple na UI ativa. Cleo utiliza nome tipográfico, sem rosto obrigatório; sua identidade principal é verbal: [guia Cleo](13-cleo-voice.md). Tokens deste documento são referência documental; a fonte única em execução é apps/web/src/shared/styles/styles.css. Assets não devem ser duplicados entre docs e apps.

## Implementação inicial — FND-06

A fonte de tokens de execução é `apps/web/src/shared/styles/styles.css`, com propriedades CSS e aliases Tailwind. O shell responsivo usa os SVGs canônicos diretamente de `docs/brand/` por imports Vite, sem duplicação; o ícone aprovado também é o favicon SVG.

A entrada editorial, botões reutilizáveis, formulário, feedbacks, painel de conta, navegação por âncoras e lista de sessões preservam os fluxos da FND-05. Só áreas disponíveis têm navegação ativa; planejamento, agenda e insights continuam nas fases correspondentes. Metadados de dispositivos conectados são escopo da issue #26.

Bodoni Moda, Manrope e IBM Plex Mono são servidas localmente com fallbacks e licenças SIL OFL 1.1, sem requisições a CDN externa; origens e hashes Git em `apps/web/public/fonts/README.md`. A integração utiliza TTFs originais; otimização WOFF2/subsets é uma oportunidade de melhoria. O botão Google usa o G oficial desde a [reformulação do planejamento](#reformulação-do-planejamento-dezembro-de-2026).

Contraste calculado (cores sólidas, não auditoria completa): Black Cherry/Porcelain 14,47:1; Morello/Porcelain 8,74:1; texto secundário/Porcelain 7,26:1; texto secundário/Paper 5,95:1; Dusty Rose/Black Cherry 8,49:1; estado sucesso 5,30:1; estado erro 6,89:1; borda #8C7674/Porcelain 4,00:1. A borda também atende 3:1 sobre Paper (3,27:1) e branco (4,24:1).

Validações obrigatórias antes de aprovar: pnpm check, pnpm test:database com CHERRY_BROWSER_TESTS=1, verificação real das fontes e assets em dev/build, Chrome desktop/mobile (320/390px), zoom 200%, teclado, foco, loading, erros e contraste contextual. O smoke test de navegador passou a integrar o CI obrigatório na FND-09; validações adicionais de marca são descritas na FND-11. Componentes de planejamento, calendários, modais e gráficos serão introduzidos com consumidores reais, evitando abstrações e telas fictícias.

### Refinamento de interação — revisão da mantenedora

Durante a resolução inicial da sessão, o shell mostra uma tela de transição neutra com a marca, sem exibir formulário de login nem conta antes de conhecer o estado autenticado. A confirmação de magic link tem tela exclusiva, ação primária e cancelamento; conserva o POST explícito que protege contra prefetch/scanners e permite verificar a intenção de entrada ou vinculação. Nenhum fluxo de autenticação, duração de sessão ou endpoint foi modificado.

Ações concluídas, como revogação, remoção de método e logout, exibem snackbar não bloqueante de 6 segundos, dispensável manualmente e com pausa durante hover/foco. Erros e instruções de envio de e-mail permanecem visíveis no conteúdo. O indicador de carregamento pertence apenas ao botão acionado; ações concorrentes são bloqueadas sem alterar a apresentação dos demais botões disponíveis. O smoke test exercita esses estados; execução local ainda necessária.

### Dispositivos e encerramento de sessão

A confirmação de magic link mantém a transição de marca até o perfil e as listas autenticadas serem resolvidos. A sessão ativa é consultada a cada 30 segundos somente com a aba visível, no retorno de foco/visibilidade e nas operações protegidas. Uma resposta 401 durante o uso autenticado mostra uma página de encerramento com ação explícita para entrar novamente; falha de rede não equivale a sessão revogada. O servidor continua sendo a autoridade e não há renovação automática. A UI não diferencia expiração de revogação remota sem evidência do servidor.

A lista de dispositivos deriva navegador, sistema e categoria do user-agent já contido na sessão cifrada; a API não retorna o user-agent bruto, token, IP nem ciphertext. Classificação aproximada, não confiável para decisões de segurança. Data de entrada e expiração vêm dos metadados existentes. Localização permanece indisponível: ambiente local usa loopback e produção ainda não possui fonte GeoIP confiável aprovada. Não há GPS, IP externo, serviço de geolocalização nem dados inventados. Última atividade, localização de produção, método de autenticação por sessão e revogação em massa continuam em #26. Sem migration, dependência nova ou alteração de TTL.

### Reenvio de magic link

O botão de solicitar link e o de vincular e-mail compartilham um intervalo progressivo de UX: 30s, 60s, depois 15min; a sequência reinicia após 15min sem solicitação aceita. A contagem é calculada por prazo absoluto e impede também o submit por teclado durante o bloqueio. O estado fica em memória e sessionStorage da aba, sem e-mail ou token. Resposta HTTP aceita inicia o intervalo, inclusive quando a resposta genérica não corresponde a envio real; não há indicação de existência de conta. Erros de rede não são apresentados como sucesso. O contador é proteção de UX, não substitui o limite no servidor (3 solicitações por e-mail em 15min e 10 por origem em 10min), nem representa o prazo exato do servidor. Recarregar a aba mantém o bloqueio, outras abas e navegadores continuam sujeitos ao servidor. Sem alteração de backend, schema ou dependências.

### Política de magic link mais recente

O servidor autoriza somente o último link emitido por e-mail normalizado e finalidade (entrada ou vinculação). O Better Auth continua responsável pela geração, hash, validade e verificação do token. A tabela MagicLinkIntent usa hashes HMAC separados de escopo, token e proprietário, com upsert atômico e consumo por DELETE condicional; não armazena e-mail ou token em texto puro. A vinculação exige o proprietário autenticado e reautenticado. Links antigos, utilizados, expirados ou de finalidade incorreta recebem 401 genérico na confirmação (vinculação continua sujeita à autorização). A UI apresenta uma página de recuperação e diferencia a finalidade pelo fragmento do link; o servidor não confia no fragmento para autorizar a operação. O POST explícito continua obrigatório. A ordem de emissão é a ordem de atualização no banco, não a ordem de entrega SMTP. Falha de entrega após emissão não reativa o link antigo; o usuário pode solicitar outro respeitando o limite. Links pendentes emitidos antes da atualização deixam de funcionar; sessões existentes são preservadas. Registros expirados deverão ser incluídos na política de limpeza da FND-10.

### Ciclo de acesso e onboarding

A Foundation persiste firstLoginAt, lastLoginAt e onboardingCompletedAt no usuário canônico. O cadastro continua representado por createdAt. O primeiro e o último login são atualizados após criação bem-sucedida de sessão por magic link ou Google, sem atualização por polling, consulta de perfil ou vinculação de e-mail. As operações min/max preservam a ordem cronológica sob concorrência. Para usuários anteriores à migration, as datas históricas não são inventadas; o próximo login registra o primeiro acesso observado após a mudança. OnboardingCompletedAt permanece nulo até existir uma jornada real de onboarding da Cherry; não há tela artificial nem marcação automática de conclusão. A apresentação, consentimento, preferências e onboarding próprio da Cleo pertencem à fase de inteligência e não foram implementados.

Após login por magic link bem-sucedido, o servidor remove apenas o contador do e-mail comprovado pelo provedor; a interface limpa o cooldown da aba. O limite global por IP não é resetado. Login Google, confirmação inválida e vinculação de e-mail não resetam os contadores. As janelas existentes continuam válidas: 3 solicitações por e-mail em 15 minutos e 10 por origem em 10 minutos.

## Validação técnica da identidade — FND-11

A fonte única de tokens continua em apps/web/src/shared/styles/styles.css: propriedades CSS no :root e aliases em @theme inline; não introduzir JSON ou pacote paralelo. A refatoração pré-Planning moveu a fonte canônica inteira para shared/styles, com atualização dos consumidores e testes; não duplicar valores. Os SVGs canônicos permanecem em docs/brand; fontes locais e respectivas licenças em apps/web/public/fonts. Sem mudanças na autenticação, dependências ou estrutura do frontend nesta etapa.

Testes Node validam paleta aprovada, unicidade de tokens, resolução de aliases e 16 pares semânticos. Cálculo de contraste sobre cores sólidas (WCAG AA: 4,5:1 texto normal; 3:1 elementos não textuais essenciais):

| Aplicação | Razão |
|---|---:|
| Ink / Porcelain | 15,20:1 |
| Black Cherry / Porcelain (logo e hover) | 14,47:1 |
| Morello / Porcelain (ação e foco) | 8,74:1 |
| Dusty Rose / Black Cherry | 8,49:1 |
| Texto secundário / Porcelain | 7,26:1 |
| Texto secundário / Paper | 5,95:1 |
| Sucesso | 5,30:1 |
| Aviso | 4,92:1 |
| Erro | 6,89:1 |
| Borda / Porcelain, Paper, branco | 4,00 / 3,27 / 4,24:1 |

O smoke Chrome verifica fontes carregadas (Bodoni Moda, Manrope, IBM Plex Mono), favicon decodificável, wordmark rasterizado em 96/112/148px, ícone em 16/32/48px, presença do ponto final e layout autenticado em 320/390px sem overflow horizontal. A confirmação depende do CI; não confundir testes de pixel/contraste com auditoria integral de acessibilidade ou legibilidade humana. Revisar em navegador real, incluindo zoom 200%, foco e teclado. Branding oficial Google, WOFF2 se medição justificar, dark mode e disponibilidade jurídica da marca não fazem parte da conclusão técnica dos assets Foundation.

## Planning — navegação e estados aprovados (PLN-00)

Projetos é a entrada de planejamento no shell autenticado; oferecer agrupamento/filtro de áreas, inclusive sem área, gerenciamento de áreas acessível a partir de Projetos e navegação de conta preservada. Não exigir página própria para cada área. PLN-01 entrega gestão funcional de áreas e o acesso correspondente; PLN-02 entrega cards/lista e detalhe de projetos. Não ativar controles ou telas sem implementação. Diferenciar Planejados e Ativos com texto e filtros; Pausados/Concluídos/Arquivados continuam acessíveis, sem misturar arquivados à visão principal por padrão. Timeline mensal/anual pertence a Execution.

Cards/lista usam título, área, status e datas/periodicidade em linguagem civil ("Março de 2027", sem dia inventado), tag de prioridade quando definida, com texto e marcador circular (baixa verde, média dourada, alta Morello). Usar cor própria, da área ou neutra como marcador (não texto sem contraste). Detalhe exibe planos de ação, tarefas, períodos e avisos acionáveis de incompatibilidade. Progresso e estimativas aparecem só quando os dados/calculadores estiverem disponíveis em PLN-09; deixar claro o intervalo e ocorrências sem estimativa. Não inventar percentuais/totais em UI ativa.

Formulários: mínimo de nome/título, cor opcional com escolha da paleta existente, campos opcionais sem valores fictícios, estados de vazio/carregamento/erro e sucesso, ações de restaurar/arquivar explícitas, foco/teclado, escopo dos avisos e confirmação de impactos. No mobile manter ações legíveis e sem depender de drag-and-drop. Reutilizar os componentes, fontes, tokens e linguagem de feedback existentes. A inclusão de ícone personalizado de área não foi aprovada como requisito inicial; adiar até evidência de uso.

### Áreas — PLN-01

A gestão de áreas ocupa seção acessível por "Áreas" na navegação autenticada existente, até PLN-02 implementar a tela de Projetos. Formulário de nome e cor opcional (paleta visual ou hexadecimal personalizado), filtros de ativas/arquivadas/todas, edição, arquivamento/restauração e exclusão explícita de áreas sem projetos vinculados. Posição é determinada pela ordenação visual, não pelo formulário. Não inclui atributos decorativos, tela vazia de projetos ou ícone personalizado. Estados de loading/erro, confirmação da operação por feedback, revisão de edição concorrente e proteção de sessão preservados. Validação no smoke Chrome e revisão manual pela mantenedora são gates do PR.

### Ordenação de áreas (PLN-01)

Nome e cor são os campos editáveis. Áreas ativas podem ser reorganizadas pela alça discreta, sem contorno permanente (mouse/toque), ou pelas setas para cima/baixo com foco na alça. Sinalizar o destino antes de soltar; persistir a ordem no servidor e confirmar com Snackbar. Áreas novas/restauradas entram no final; registros arquivados não são reordenáveis.

### Refinamento visual (revisão PLN-01)

O seletor de cor de área apresenta círculos nomeados com seleção indicada por marca de confirmação, preservando as cores já existentes, com opções adicionais, cor personalizada e Sem cor. Os controles nativos permitem navegação pelo teclado e não alteram a paleta de identidade da interface. O código hexadecimal ou nulo continua sendo persistido pelo contrato existente.

Reunir Editar, Arquivar/Restaurar e Excluir em menu contextual de três pontos. No desktop, mostrar o acionador ao passar o cursor, ao focar a linha ou ao abrir o menu; no toque, manter sempre visível. Abrir por clique ou teclado, navegar com setas e fechar com Escape ou ao sair do menu. Preservar a identidade visual da Cherry. Exigir confirmação nominal para exclusão definitiva, explicar que áreas vinculadas a projetos só podem ser arquivadas e confirmar a operação por Snackbar. Controles secundários indisponíveis têm superfície neutra e borda suave; foco, contraste e alvos de 44px permanecem.

Criação, edição e confirmação de exclusão de áreas abrem em modais nativos (dialog modal), sem deslocar a lista. Fundo inerte, conteúdo rolável em telas pequenas, foco inicial no nome ou em Cancelar para exclusão, retorno ao acionador (ou título quando inexistente) e Escape para cancelar. Não fechar por clique no fundo, para evitar perder alterações, nem permitir cancelamento durante uma mutação pendente. Erros de salvamento permanecem visíveis dentro do formulário; falhas de exclusão retornam à lista com erro. Manter confirmação nominal, contratos, proteção de concorrência e Snackbar de sucesso.

### Projetos — PLN-02

Projetos passa a ser a entrada do shell autenticado. Lista padrão e alternativa de cards, filtro de área (inclusive sem área) e status; arquivados aparecem somente por filtro explícito. Card e detalhe apresentam status textual, título, cor efetiva como marcador, área e fronteiras civis. Nome abre detalhe; ações Editar/Arquivar/Restaurar no detalhe. Criação e edição em Modal existente com campos opcionais, seletor de período próprio com campos alinhados, calendário em estilo Cherry, precisão mês aproximado/dia exato e opção de limpar datas (início previsto não permite dias ou meses anteriores à data atual no fuso da conta; preservar início histórico já cadastrado até que seja alterado), seletor de prioridade com opções e marcadores coloridos, paleta compartilhada com Áreas (cor própria ou herança); estados vazios, carregando e erro. Arquivamento confirma pelo nome e informa quantidade de sessões futuras ou em andamento, sem cancelá-las. Restauração exige seleção de estado. Gerenciamento de áreas acessível pela navegação e botão Gerenciar áreas. Não exibir planos, tarefas, progresso, estimativas ou calendário fictícios antes de seus módulos.
Erros de operação e validação de período em Áreas e Projetos usam Snackbar temporário (6 segundos, pausa ao passar o cursor ou focar, fechamento manual). Em modais, a notificação fica na camada do próprio modal. Falha de carregamento mantém apenas texto contextual com ação de tentar novamente; não fixa banners de erro na página.


### Tarefas e Inbox — PLN-04

O nome do plano abre uma tela própria, no padrão do detalhe de projeto: retorno ao projeto, título, status, período, descrição e menu de ações, seguidos da lista de tarefas. Ao voltar, a lista de planos conserva filtro e página, e o foco retorna ao plano. A tela substitui o modal de leitura.

Tarefa usa as linhas, menus, modais e feedbacks já existentes: título, estado textual da ocorrência ("A fazer"), prazo, estimativa individual, quantidade de itens e prioridade. Totais e percentuais continuam reservados à PLN-09. O formulário exige somente o nome; prazo aceita dia exato. O checklist adiciona por botão ou Enter, reordena e remove por botões de 44px com nome acessível, sem depender de arrastar. Arquivar informa sessões futuras; restaurar é direto. Plano ou projeto arquivado mostra as tarefas somente para leitura, com a orientação de restaurar.

Inbox é um item de Planejamento, no menu lateral e no compacto, com a mesma lista e formulário para tarefas sem plano. Mover para um plano, filtros e Kanban pertencem à PLN-08.

### Estados e checklist da tarefa — PLN-05

A lista do plano e da Inbox ganha o seletor "Estado", ao lado do filtro de arquivamento, com "Todos os estados" por padrão: tarefa concluída ou cancelada continua visível, com o estado em texto. Tarefa arquivada mostra os dois ("Arquivada · Concluída"), porque arquivar não substitui o estado.

O detalhe reúne as ações de estado permitidas em botões secundários, a data de conclusão no fuso da pessoa e o checklist com caixas nativas em linhas de 44px. Marcar um item não fecha o detalhe nem conclui a tarefa. Com a tarefa concluída ou cancelada, as caixas ficam somente para leitura, com a orientação de reabrir. Cancelar sempre pede confirmação; concluir, apenas quando há sessões futuras ou em andamento, informando que permanecem intactas.

### Tarefas recorrentes — PLN-06

O formulário de criação traz “Repetição” em `OptionChips`: não se repete, diária, semanal ou mensal. Com repetição, o prazo dá lugar a intervalo, dias da semana ou dia do mês, início e término, com o calendário já existente. Um resumo em texto descreve a regra, avisa quando há meses pulados e mostra o fuso usado. Na edição, a regra aparece somente para leitura.

A linha mostra o ícone de repetição, o resumo da regra e a data da ocorrência aberta mais antiga; concluir avança para a próxima e o aviso nomeia a data concluída. O painel tem botões para a data anterior e a próxima. “Cancelar esta data” informa que as outras continuam.

## Reformulação do planejamento (dezembro de 2026)

Direção aprovada pela mantenedora a partir do [protótipo](brand/ui-redesign-prototype.html), do [inventário](brand/ui-redesign-feature-inventory.md) e do [plano de implementação](brand/ui-redesign-implementation-plan.md). Onde divergir das seções anteriores de Planning, vale esta. Paleta, fontes, contratos da API e regras de negócio não mudaram.

### Projetos, planos e tarefas

- **Lista como padrão.** Projetos abre em lista, agrupada por status; cards são a alternativa. O título é o link da linha, e o menu de três pontos reúne as ações.
- **Planos expansíveis.** Dentro do projeto, os planos começam recolhidos e mostram as primeiras 25 tarefas ao expandir. “Ver todas as tarefas” abre a tela do plano.
- **Estado.** O marcador circular (`StatusGlyph`) sempre acompanha o texto do estado. Uma tarefa pode ser concluída e reaberta pela lista; “Marcar como pendente” devolve para “A fazer” uma tarefa em andamento.
- **Painel de tarefa.** O detalhe abre ao lado da lista no desktop e ocupa a tela até 760px. Escape fecha, e o foco volta à tarefa.
- **Captura rápida.** “Nova tarefa” abre um campo na própria lista. Fechar guarda o rascunho, separado por plano e pela Inbox; “Mais detalhes” leva o texto ao formulário completo.
- **Ordem.** Além da alça e das setas do teclado, o menu oferece “Mover para cima” e “Mover para baixo”. Até 760px a alça não aparece.

### Áreas

Linhas compactas com até três projetos de cada área e “e mais N”, que abre Projetos já filtrado. Uma área sem projetos não mostra texto extra.

### Formulários

- **Janela única (`FormDialog`).** Cabeçalho e rodapé fixos, campos roláveis. Ocupa a tela inteira até 760px.
- **Opções visíveis (`OptionChips`).** Área, status e prioridade são botões de opção nativos, sem lista suspensa. O calendário abre dentro do formulário.
- **Descarte.** Sair com alterações pergunta “Descartar o que você preencheu?”. Escape de novo continua a edição.
- **Conflito de edição.** Quando o registro mudou em outro lugar, a janela continua aberta e mostra, campo a campo, o que mudou. A pessoa escolhe entre manter o que escreveu e usar a versão atual; nada é sobrescrito sem escolha. Ao confirmar uma ação sobre uma versão antiga, “Atualizar revisão” ocupa o lugar do botão de confirmar.

### Conta e acesso

- **Três telas:** Visão geral, Métodos de entrada e Dispositivos conectados. São abas no desktop; até 760px, uma lista com “Voltar para Conta”.
- **Confirmação.** Remover um método e revogar uma sessão sempre perguntam antes.
- **Novo login.** Quando a API exige uma entrada recente (`REAUTHENTICATION_REQUIRED`), a janela “Entre novamente para continuar” oferece só os métodos da conta. A ação fica até 15 minutos em `localStorage`, com o identificador do usuário e sem token. Depois do login ela volta como a mesma confirmação, nunca executada. Outra conta, prazo vencido ou registro inválido descartam a ação. Para vincular um método, o foco volta ao botão.
- **G do Google.** `apps/web/src/assets/google-g.png` é o arquivo publicado nas [diretrizes de marca do Google](https://developers.google.com/identity/branding-guidelines), sem alteração, exibido a 20px sobre fundo branco. Não redesenhar, recolorir nem carregar de terceiros. A verificação de marca pelo Google continua sendo pré-requisito do lançamento.
- **Nome.** Os textos do aplicativo dizem “o Cherry”. O e-mail de entrada ainda diz “a Cherry” ([TD-008](technical-debt.md)).

### Carregamento, erro e vazio

`LoadState` atende Projetos, planos, tarefas, Inbox e Áreas. O carregamento é anunciado uma vez, e as linhas de espera ficam ocultas para leitores de tela e param com `prefers-reduced-motion`. A falha usa `role="alert"` e “Tentar novamente”. Listas vazias dizem o próximo passo e distinguem “ainda não há nada” de “nenhum resultado com estes filtros”.
