# cherry. — The Art of Planning

> Grandes planos. Pequenos passos.

Documentação de produto e engenharia · v0.2 · 16/12/2026

Cherry é um planejador pessoal que transforma projetos em planos de ação, tarefas e sessões de execução sincronizadas com o Google Agenda.

## Índice

| Documento                                                      | Conteúdo                                          |
| -------------------------------------------------------------- | ------------------------------------------------- |
| [01 — Visão de produto](docs/01-product-vision.md)             | Propósito, posicionamento, personas e escopo      |
| [02 — PRD](docs/02-product-requirements.md)                    | Requisitos, prioridades e critérios de aceitação  |
| [03 — Arquitetura](docs/03-software-architecture.md)           | Módulos, stack, infraestrutura e fluxos           |
| [04 — Domínio](docs/04-domain-model.md)                        | Entidades, estados, recorrência e regras          |
| [05 — API](docs/05-api-specification.md)                       | Contratos REST e erros                            |
| [06 — Google Agenda](docs/06-google-calendar.md)               | OAuth, disponibilidade, sincronização e conflitos |
| [07 — Design system](docs/07-design-system.md)                 | Brand board, tokens e componentes                 |
| [08 — Roadmap](docs/08-development-roadmap.md)                 | Fases, entregas e dependências                    |
| [09 — Testes](docs/09-testing-strategy.md)                     | Testes, cenários e qualidade                      |
| [10 — Segurança e privacidade](docs/10-security-privacy.md)    | Proteção, consentimento, LGPD e operação          |
| [11 — IA](docs/11-ai-strategy.md)                              | Capacidades, limites e validação                  |
| [12 — Engineering standards](docs/12-engineering-standards.md) | Convenções, qualidade e contribuição              |
| [13 — Cleo](docs/13-cleo-voice.md)                             | Identidade verbal da assistente                   |
| [Brand assets](docs/brand/README.md)                           | Identidade e arquivos vetoriais                   |
| [ADRs](docs/adr/README.md)                                     | Registro de decisões e pendências                 |
| [Refatoração do frontend](docs/frontend-refactoring-plan.md)   | Fases, regras e pontos de parada                  |

## Estado das decisões

- **Aprovado:** nome Cherry; estética Cherry sofisticada/editorial; fluxo projeto → plano de ação → tarefas diárias/semanais → Google Agenda; Google e magic link na Foundation; Cleo com identidade verbal, sem avatar obrigatório; padrões de engenharia; baseline arquitetural FND-01 e assets vetoriais aprovados pela mantenedora.
- **Baseline conceitual:** brand board e roadmap v1 apresentados e bem recebidos; ainda passíveis de refinamento na implementação.
- **Proposto:** regras detalhadas, contratos REST além dos implementados, freemium e critérios quantitativos de qualidade. Validar nas issues correspondentes.
- **Implementado na Foundation:** ferramentas, React/NestJS, PostgreSQL/Prisma, migrations, fixtures e autenticação Better Auth com Google OIDC, magic link, sessões e isolamento por usuário. Login externo Google e entrega SMTP de produção ainda dependem da configuração e validação da mantenedora. POC descartável de Calendar e sincronização incremental validadas; integração persistente, planejamento funcional e produção permanecem pendentes.

A documentação está em português; nomes de arquivos, identificadores de código e módulos em inglês. Nenhum prazo de entrega foi presumido.

## Como trabalhar com estes documentos

1. Revisar os ADRs e pendências antes de iniciar a implementação.
2. Criar issues pequenas ligadas a IDs de requisitos e critérios de aceitação.
3. Atualizar os documentos afetados no mesmo pull request que modifica contratos ou regras.
4. Não tratar exemplos e propostas como comportamento já implementado.

Foundation concluída em 17/12/2026; assets vetoriais, contraste, tamanhos e integração aprovados. Licenças das fontes documentadas; registro de marca e hospedagem de produção permanecem pendentes. A estrutura frontend está descrita na arquitetura (#35). Planning v0.2 foi refinada na PLN-00 (#37), com baseline funcional em [PRD](docs/02-product-requirements.md), contratos de [API](docs/05-api-specification.md) e [ADR-014](docs/adr/014-planning-contracts.md) aprovados como baseline; funcionalidades e migrations serão entregues nas issues do épico #12.

## Desenvolvimento local

Requisitos: Node.js **24.24.0**, pnpm **10.34.10** e Docker com Compose. `.node-version`, `packageManager` e engines mantêm as versões da FND-02. Ative o Node no gerenciador de sua preferência. Se o pnpm já estiver disponível, use-o diretamente; com Corepack disponível, `corepack pnpm` executa a versão fixada. Para os scripts que chamam pnpm, disponibilize seu launcher no PATH (por exemplo, `corepack enable` na sua instalação, por sua iniciativa). No PowerShell com scripts bloqueados, use `pnpm.cmd`; não é preciso alterar a política de execução.

Na raiz, instale com lockfile congelado e copie `.env.example` para `.env` (PowerShell: `Copy-Item .env.example .env`; Unix: `cp .env.example .env`). Preserve qualquer `.env` existente e ajuste apenas as variáveis necessárias.

```sh
pnpm install --frozen-lockfile
pnpm db:up
pnpm --filter @cherry/api db:deploy
pnpm --filter @cherry/api db:seed
```

Confira `DATABASE_URL` no `.env` antes de aplicar migrations. As credenciais e a porta devem corresponder ao seu PostgreSQL local; valores personalizados precisam ser codificados para URL. Preserve o `.env` existente e adicione apenas as variáveis novas. `db:seed` é opcional e explícito; não roda na inicialização e não sobrescreve linhas existentes.

Para iniciar o PostgreSQL local e os dois servidores de desenvolvimento em um único terminal, com Docker Desktop/Compose disponível e o banco já migrado:

```sh
pnpm dev
```

O comando aguarda o PostgreSQL e usa a execução paralela nativa do pnpm para API e web. Aguarde ambos os servidores estarem prontos antes de abrir o navegador. Não instala dependências, aplica migrations, executa seed nem inicia Mailpit automaticamente. Use Ctrl+C para encerrar os processos de desenvolvimento; o banco permanece ativo para preservar o fluxo local. Para parar o banco, execute pnpm db:down explicitamente. Se um processo falhar, interrompa a execução e investigue o log correspondente.

Os comandos individuais continuam disponíveis em dois terminais separados, na raiz:

```sh
pnpm dev:api
```

```sh
pnpm dev:web
```

Abra http://127.0.0.1:5173. A aplicação consulta `/api/v1/health` pelo proxy do Vite e mostra carregamento, conexão confirmada ou indisponibilidade (timeout de cinco segundos). A API usa o adaptador Express padrão do NestJS e escuta apenas em `127.0.0.1`, assim como o servidor Vite. Não é necessário liberar CORS.

### Autenticação local

Preserve seu `.env` e acrescente as novas variáveis de `.env.example`. `AUTH_ORIGIN=http://127.0.0.1:5173` é a origem exata usada no navegador; não misture `localhost` e `127.0.0.1`. Gere um segredo local e coloque-o somente em `AUTH_SECRET` do `.env`:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
docker compose --profile mail up -d mailpit
pnpm --filter @cherry/api db:deploy
```

O Mailpit opcional captura e-mails localmente em http://127.0.0.1:8025, SMTP `127.0.0.1:1025`, sem credenciais e sem envio real. Imagem fixada em `axllent/mailpit:v1.35.1`, conforme [imagens oficiais](https://mailpit.axllent.org/docs/install/docker/). Não publica portas fora do loopback nem acrescenta volume. Para encerrar apenas a caixa de teste, use `docker compose --profile mail stop mailpit`. Os testes automatizados substituem a fronteira de envio; não dependem dessa caixa.

`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`/`SMTP_PASSWORD` e `SMTP_FROM` configuram Nodemailer. Usuário e senha são opcionais localmente e devem ser fornecidos juntos. Para produção, a mantenedora escolhe SMTP e remetente autorizado, TLS (por exemplo SMTPS 465 com `SMTP_SECURE=true`), quotas, domínio e política de dados. Não foi contratado serviço. Falhas de entrega geram log sanitizado, mantendo a resposta pública genérica; receber a confirmação na tela não comprova entrega.

Para habilitar Google, a mantenedora deve criar/configurar um cliente OAuth **Web** no Google Cloud, preencher `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no backend e configurar consentimento/usuários de teste. Redirect URI exata:

```text
http://127.0.0.1:5173/api/v1/auth/engine/callback/google
```

Use a mesma origem no cliente e em `AUTH_ORIGIN`; em produção, substitua pelo domínio HTTPS e registre a URI correspondente. A API solicita somente `openid email profile`, sem Calendar e sem tokens offline. A ausência do par Google deixa o botão indisponível e mantém o fluxo por e-mail; configuração parcial falha. Não coloque segredos em variáveis `VITE_`. Reinicie os processos após configurar.

Na interface: solicite o link, abra-o no Mailpit e clique em **Confirmar entrada**. O token chega no fragmento, é removido da barra e não é consumido por GET/preview. Para vincular outro método, autentique-se há menos de cinco minutos, use a ação na conta e prove controle no Google ou no e-mail da conta. E-mail coincidente não associa contas automaticamente. Para entrar novamente, saia e use um método já vinculado. O último método não pode ser removido. Não há recuperação administrativa, troca de e-mail ou bypass local.

Sessões duram no máximo 24 horas, sem renovação automática. Cookies HttpOnly/SameSite=Lax, Secure em HTTPS; sem tokens em Web Storage. Em produção, servir SPA/API sob a mesma origem, terminar TLS e não registrar query strings/corpos de autenticação no proxy. O proxy Vite é exclusivamente local. [ADR-012](docs/adr/012-authentication-provider.md) registra fonte de identidade, armazenamento cifrado, limites e custos.

`pnpm check` valida aplicações sem banco. `pnpm test:database` valida também T-22 a T-28 em PostgreSQL descartável: migration em banco vazio, upgrade da FND-04 com dados, seed idempotente e testes HTTP reais. Google/JWKS e entrega de e-mail são fronteiras controladas nesses testes; não equivalem a login real Google ou entregabilidade de produção. Nenhuma migration ou teste desta entrega altera automaticamente o banco local da mantenedora.

```sh
curl http://127.0.0.1:3000/api/v1/health
curl http://127.0.0.1:5173/api/v1/health
```

Ambas as consultas devem retornar HTTP 200 com `{"status":"ok"}`. No PowerShell, use `curl.exe` ou `Invoke-RestMethod`. Esse endpoint mantém o contrato de liveness e não consulta o PostgreSQL a cada requisição. A API verifica a conexão com o banco ao iniciar e fecha o pool ao encerrar; exige `DATABASE_URL` válida e banco disponível. Não há endpoint de readiness adicional. O proxy pertence ao servidor de desenvolvimento: `vite preview` e o build estático não incluem um proxy de produção.

| Variável            | Padrão do exemplo   | Consumidor                                                                                     |
| ------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| `API_PORT`          | `3000`              | API e proxy Vite; inteiro de 1 a 65535; ausência usa 3000, valor inválido falha explicitamente |
| `POSTGRES_USER`     | `cherry_local`      | PostgreSQL local; obrigatório no Compose                                                       |
| `POSTGRES_PASSWORD` | `cherry_local_only` | Senha exclusivamente local de desenvolvimento; obrigatória no Compose                          |
| `POSTGRES_DB`       | `cherry`            | Banco local; obrigatório no Compose                                                            |
| `POSTGRES_PORT`     | `5432`              | Porta no host, vinculada a 127.0.0.1; altere se ocupada                                        |

A API e os comandos Prisma leem `.env` da raiz pelo suporte nativo do Node. `DATABASE_URL` é obrigatória para a conexão da API e para migrations/seed; o exemplo usa `postgresql://cherry_local:cherry_local_only@127.0.0.1:5432/cherry`. Geração/validação do Client não precisam de um banco ativo. O Vite lê apenas `API_` para configurar seu proxy no servidor; nenhuma credencial de banco é injetada no bundle web. Reinicie os processos após alterar sua configuração. Variáveis já exportadas no terminal têm precedência sobre o arquivo.

### PostgreSQL

Imagem fixada em `postgres:18.7-bookworm`. O Compose da FND-03 e o volume `cherry_postgres_data` foram preservados. O volume monta `/var/lib/postgresql`, conforme a convenção da imagem PostgreSQL 18. O schema físico, suas diferenças em relação ao modelo lógico e o diagrama estão em [Domínio](docs/04-domain-model.md#modelo-físico-inicial--fnd-04).

```sh
docker compose config --quiet
pnpm db:status
docker compose exec -T postgres pg_isready -U cherry_local -d cherry
docker compose exec -T postgres psql -U cherry_local -d cherry -c "SELECT 1 AS connection_check;"
pnpm db:down
```

Os comandos acima usam os nomes do exemplo; adapte-os se alterar usuário ou banco. `db:up` espera o health check ficar saudável. `db:down` encerra os serviços preservando o volume; não use `down -v` se quiser manter os dados. Credenciais e nome do banco são usados na primeira inicialização do volume: editar `.env` não modifica usuários de um banco existente. Não reutilize as credenciais locais em ambientes externos nem versione `.env`.

### Qualidade e builds

| Comando                             | Responsabilidade                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm lint`                         | ESLint 10, TypeScript recomendado, React Hooks e React Refresh; zero warnings                                                   |
| `pnpm format:check` / `pnpm format` | Verifica / aplica Prettier com LF                                                                                               |
| `pnpm typecheck`                    | Configuração ESLint e ambos os apps com TypeScript strict, sem emissão                                                          |
| `pnpm build`                        | Builds NestJS e Vite; saídas em `apps/api/dist` e `apps/web/dist`                                                               |
| `pnpm test`                         | Testes pequenos de configuração, endpoint HTTP e cliente de health check                                                        |
| `pnpm test:database`                | Cria PostgreSQL descartável, aplica migrations, executa seed duas vezes, verifica drift e testa integridade e integração NestJS |
| `pnpm check`                        | Lint, formatação, tipagem, builds e testes                                                                                      |
| `pnpm audit`                        | Consulta os avisos conhecidos das dependências                                                                                  |

Depois do build, `pnpm --filter @cherry/api start` executa a API compilada e `pnpm --filter @cherry/web preview` serve o frontend estático para inspeção. A comunicação entre eles nesse modo exige um proxy same-origin, ainda fora do escopo de infraestrutura desta entrega.

O TypeScript compartilhado permanece strict. A web usa ESM, JSX e resolução Bundler; a API usa NodeNext com CommonJS emitido pelo tipo padrão do pacote e decorators/metadata do NestJS. Não foram introduzidos aliases ou pacotes compartilhados sem consumidor.

Os testes usam o runner nativo do Node 24. A exceção são os hooks React, em `apps/web/src/**/*.test.ts(x)`, executados com Vitest, Testing Library e jsdom como dependências de desenvolvimento da web. Os testes dos clientes importam TypeScript com type stripping; a API é testada após compilação para preservar decorators. A FND-09 integrou `pnpm check`, testes de PostgreSQL/HTTP e smoke de navegador ao CI obrigatório; CodeQL também está ativo. Não há infraestrutura de produção ou deploy automático. Ver [Engineering Standards](docs/12-engineering-standards.md) e [Testes](docs/09-testing-strategy.md).

O Prettier preserva a documentação histórica em `docs/`, `AGENTS.md`, os assets aprovados e o lockfile gerado, conforme a FND-02. Os arquivos das aplicações e o README entram nas verificações por padrão.

### Versões e decisões

| Grupo               | Versões exatas                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime e workspace | Node 24.24.0; pnpm 10.34.10                                                                                                            |
| Web                 | React / React DOM 19.3.1; Vite 8.4.4; plugin React 6.3.1; Tailwind / plugin Vite 4.3.5                                                 |
| API                 | NestJS common/core/platform-express 12.7.2; CLI 12.0.15; reflect-metadata 0.2.2; RxJS 7.8.2                                            |
| Tipos               | @types/node 24.19.5; @types/react 19.3.4; @types/react-dom 19.3.0                                                                      |
| Qualidade           | TypeScript 6.0.3; ESLint 10.17.0; @eslint/js 10.0.1; Prettier 3.10.3; typescript-eslint 8.76.0; React Hooks 7.1.1; React Refresh 0.5.8 |
| Testes de hooks     | Vitest 5.1.2; Testing Library React 16.3.3 / DOM 10.4.2; jsdom 31.0.1                                                                  |

Todas as dependências diretas estão fixadas e o lockfile registra as transitivas. TypeScript 6 e ESLint 10 foram preservados, sem downgrade. Os peers estritos e engines continuam habilitados. A CLI Nest 12.0.15 fixa minimatch 11.0.9, afetado pelo [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w); um override restrito a `@nestjs/cli>minimatch` aplica 11.0.13. Remova-o quando a CLI adotar um patch corrigido e a auditoria continuar limpa. O override `better-auth>vitest` mantém o Vitest fora da árvore de produção da API; ver [Testes](docs/09-testing-strategy.md).

Referências oficiais: [React com Vite](https://react.dev/learn/build-a-react-app-from-scratch), [Vite 8](https://vite.dev/blog/announcing-vite8.html), [Tailwind com Vite](https://tailwindcss.com/docs/installation/using-vite), [NestJS](https://docs.nestjs.com/first-steps), [TypeScript](https://www.typescriptlang.org/tsconfig/), [ESLint flat config](https://eslint.org/docs/latest/use/configure/configuration-files), [PostgreSQL 18.7](https://www.postgresql.org/docs/18/release-18-7.html), [imagem PostgreSQL](https://hub.docker.com/_/postgres) e [compatibilidade Prisma 7](https://docs.prisma.io/docs/orm/v7/reference/supported-databases).

### Persistência, migrations e fixtures

Prisma CLI, Client e adaptador PostgreSQL estão fixados em **7.10.1**, com driver `pg` **8.23.1**. Prisma 8 ainda era release candidate na seleção desta entrega. Node 24.24.0, TypeScript 6.0.3, NestJS 12.7.2 e PostgreSQL 18.7 foram mantidos e validados em execução real. Um override restrito a `@prisma/config>effect` aplica **3.22.1**, corrigindo [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) sem mudar a versão principal dessa dependência.

A única fonte dos modelos é `apps/api/prisma/schema.prisma`. O Client CommonJS é gerado em `apps/api/src/generated/prisma`, ignorado no Git, lint e Prettier por ser saída de ferramenta; a compilação ainda inclui o código gerado. Dev, build e typecheck geram o Client antes de usá-lo. Não há postinstall automático, repositories genéricos ou entidades ORM expostas ao frontend.

| Comando na raiz                                                  | Responsabilidade                                                  |
| ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| `pnpm --filter @cherry/api db:generate`                          | Gerar o Prisma Client                                             |
| `pnpm --filter @cherry/api db:validate`                          | Validar o schema                                                  |
| `pnpm --filter @cherry/api db:deploy`                            | Aplicar migrations pendentes no banco de `DATABASE_URL`           |
| `pnpm --filter @cherry/api db:status`                            | Consultar o histórico das migrations                              |
| `pnpm --filter @cherry/api db:migrate --name descriptive_change` | Criar/evoluir migrations em um banco local de trabalho apropriado |
| `pnpm --filter @cherry/api db:seed`                              | Compilar e inserir explicitamente as fixtures                     |

Para visualizar e editar os dados locais pelo Prisma Studio, execute `pnpm db:studio` na raiz e abra o endereço exibido pela CLI. O script roda no contexto da API e carrega o `.env` da raiz, como os demais comandos Prisma. Use apenas com o banco de desenvolvimento e confira a `DATABASE_URL` antes de editar registros.

O `db:status` da raiz consulta os containers; o comando filtrado da API consulta migrations. Não usar `db push` como substituto do histórico. Não usar `migrate reset`, apagar volumes ou aceitar sugestões de reset sobre um banco existente sem autorização. `migrate dev` usa shadow database; seu usuário precisa da permissão correspondente ou de uma configuração explícita em um ambiente de trabalho isolado.

Migrations versionadas, ambas transacionais:

- `20261217000100_initial_schema`: tabelas, enums, FKs e índices representáveis no Prisma.
- `20261217000200_integrity`: checks, extensão `btree_gist`, exclusão de sobreposição de sessões e índices únicos parciais de conexões/mapeamentos ativos. A role de migrations precisa poder instalar a extensão.

Não editar migrations já aplicadas. Para evolução, gerar e revisar uma nova migration, incluindo o SQL complementar necessário, e validar novamente em banco vazio. O teste compara banco e schema com `migrate diff --exit-code`; o Prisma não representa todas as constraints SQL, portanto esse diff cobre apenas os recursos suportados. Os testes de invariantes complementam essa verificação. Nunca remover checks ou índices SQL customizados apenas para eliminar avisos do Prisma.

Em falha, interromper a implantação, verificar `migrate status`, logs restritos e `_prisma_migrations`, avaliar backup e preservar dados. Priorizar forward-fix por nova migration. `migrate resolve` exige diagnóstico do estado real; não equivale a rollback. Não há down migration ou restauração de produção implementada nesta etapa. Ensaios e decisões de recuperação operacional permanecem pendentes antes de produção.

As fixtures usam UUIDs na faixa `f0040000-0000-4000-8000-*`, e-mails `example.invalid`, datas e timestamps fixos. São 26 registros: dois usuários, duas áreas, dois projetos, dois planos, quatro tarefas (incluindo Inbox e recorrente), um item de checklist, uma regra semanal, cinco ocorrências, dois estados de checklist, quatro sessões e uma disponibilidade. Não há identidades de login, senhas ou tokens fictícios. A seed usa uma transação e upserts com atualização vazia: reexecutá-la não duplica dados, apaga registros ou desfaz edições locais. Colisões incompatíveis falham e fazem rollback, sem reset automático.

`pnpm test:database` exige Docker disponível e a imagem `postgres:18.7-bookworm` (pode ser obtida com `docker pull postgres:18.7-bookworm`). O runner usa container com nome aleatório, porta dinâmica vinculada ao loopback e dados em tmpfs. Ele substitui `DATABASE_URL` apenas nos subprocessos de teste e remove somente o container que criou, inclusive em falhas. Não usa o banco ou volume de desenvolvimento, não executa reset e não depende de variáveis de teste apontando para um banco existente. `pnpm check` continua sem depender de infraestrutura; execute também `pnpm test:database` para validar persistência.

FND-05 acrescenta autenticação, sessão delegada com persistência cifrada, reautenticação, vinculação e autorização HTTP por proprietário. As FKs não substituem esses controles. Google Calendar OAuth, motores de recorrência/agendamento, processamento de outbox e criptografia de credenciais Calendar permanecem fora da implementação. A próxima issue só começa após revisão e aprovação da mantenedora.

### Planos de ação — PLN-03, fundação backend

A primeira etapa da issue #40 disponibiliza `/api/v1/projects/:projectId/plans` (GET/POST), `/api/v1/projects/:projectId/plans/order` (PATCH) e `/api/v1/plans/:id` (GET/PATCH/DELETE), com autenticação, isolamento por proprietário, datas civis dia/mês, estados explícitos, ordenação e versão otimista. Projeto arquivado bloqueia mutações dos planos; arquivamento com impacto exige revisão da contagem de sessões. Contratos e decisões aprovadas em [API](docs/05-api-specification.md) e [ADR-014](docs/adr/014-planning-contracts.md).

Para o banco local, confira `DATABASE_URL` e aplique a nova migration com `pnpm --filter @cherry/api db:deploy`; não use reset. Os testes `pnpm test:api`, `pnpm check` e `pnpm test:database` validam contratos, qualidade e integração; a suíte de banco cria infraestrutura descartável e não migra o banco de desenvolvimento. Requisitos de Node/pnpm/Docker e configuração de autenticação continuam os mesmos. Planos têm interface no detalhe do projeto. [Débitos técnicos](docs/technical-debt.md) permanecem preservados.

### Tarefas e Inbox — PLN-04

`/api/v1/tasks` (GET/POST) e `/api/v1/tasks/:id` (GET/PATCH) gerenciam tarefas de um plano ou da Inbox, com checklist e uma ocorrência única criada na mesma transação. Não há migration nova. Conclusão, recorrência, filtros e Kanban pertencem às próximas issues. Contratos em [API](docs/05-api-specification.md) e [ADR-014](docs/adr/014-planning-contracts.md).

### Tarefas recorrentes — PLN-06

`POST /api/v1/tasks` aceita `recurrence` (diária, semanal ou mensal, com intervalo e término opcional) e cria tarefa, regra e ocorrências na mesma transação. As listas de `/api/v1/occurrences` mantêm o horizonte de 90 dias, sem worker. A migration `20261227000100_recurrence_generation` precisa ser aplicada com `pnpm --filter @cherry/api db:deploy`. Alterar ou encerrar uma série pertence à PLN-07.

### Interface — FND-06

O frontend tem uma implementação inicial do shell responsivo Cherry e tokens semânticos em `apps/web/src/shared/styles/styles.css`. Assets SVG vêm de `docs/brand`; fontes licenciadas são servidas localmente. A navegação da conta preserva os métodos de autenticação e sessões existentes. O [Design System](docs/07-design-system.md) registra o escopo, decisões e validações pendentes.
