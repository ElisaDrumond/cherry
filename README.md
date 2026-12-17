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

## Estado das decisões

- **Aprovado:** nome Cherry; estética Cherry sofisticada/editorial; fluxo projeto → plano de ação → tarefas diárias/semanais → Google Agenda; Google e magic link na Foundation; Cleo com identidade verbal, sem avatar obrigatório; padrões de engenharia; baseline arquitetural FND-01 e assets vetoriais aprovados pela mantenedora.
- **Baseline conceitual:** brand board e roadmap v1 apresentados e bem recebidos; ainda passíveis de refinamento na implementação.
- **Proposto:** detalhes de implementação da stack, provedor de identidade, regras detalhadas, contratos REST, freemium e critérios quantitativos de qualidade. Validar nas issues correspondentes.
- **Implementado na Foundation:** base de ferramentas, frontend mínimo, API com health check e PostgreSQL local. Autenticação, regras de negócio, integrações e infraestrutura de produção permanecem pendentes.

A documentação está em português; nomes de arquivos, identificadores de código e módulos em inglês. Nenhum prazo de entrega foi presumido.

## Como trabalhar com estes documentos

1. Revisar os ADRs e pendências antes de iniciar a implementação.
2. Criar issues pequenas ligadas a IDs de requisitos e critérios de aceitação.
3. Atualizar os documentos afetados no mesmo pull request que modifica contratos ou regras.
4. Não tratar exemplos e propostas como comportamento já implementado.

Revisão documental v0.2. Assets vetoriais aprovados para uso; validação técnica de integração, tamanhos e contraste ainda pendente. Licença e hospedagem ainda indefinidas.

## Desenvolvimento local — FND-03

Requisitos: Node.js **24.24.0**, pnpm **10.34.10** e Docker com Compose. `.node-version`, `packageManager` e engines mantêm as versões da FND-02. Ative o Node no gerenciador de sua preferência. Se o pnpm já estiver disponível, use-o diretamente; com Corepack disponível, `corepack pnpm` executa a versão fixada. Para os scripts que chamam pnpm, disponibilize seu launcher no PATH (por exemplo, `corepack enable` na sua instalação, por sua iniciativa). No PowerShell com scripts bloqueados, use `pnpm.cmd`; não é preciso alterar a política de execução.

Na raiz, instale com lockfile congelado e copie `.env.example` para `.env` (PowerShell: `Copy-Item .env.example .env`; Unix: `cp .env.example .env`). Preserve qualquer `.env` existente e ajuste apenas as variáveis necessárias.

```sh
pnpm install --frozen-lockfile
pnpm db:up
```

Em dois terminais separados, na raiz:

```sh
pnpm dev:api
```

```sh
pnpm dev:web
```

Abra http://127.0.0.1:5173. A página mínima consulta `/api/v1/health` pelo proxy do Vite e mostra carregamento, conexão confirmada ou indisponibilidade (timeout de cinco segundos). Não representa o design system ou uma tela definitiva. A API usa o adaptador Express padrão do NestJS e escuta apenas em `127.0.0.1`, assim como o servidor Vite. Não é necessário liberar CORS.

```sh
curl http://127.0.0.1:3000/api/v1/health
curl http://127.0.0.1:5173/api/v1/health
```

Ambas as consultas devem retornar HTTP 200 com `{"status":"ok"}`. No PowerShell, use `curl.exe` ou `Invoke-RestMethod`. Esse endpoint confirma que a API responde; não testa o PostgreSQL, pois ainda não há consumidor de persistência. O proxy pertence ao servidor de desenvolvimento: `vite preview` e o build estático não incluem um proxy de produção.

| Variável            | Padrão do exemplo   | Consumidor                                                                                     |
| ------------------- | ------------------- | ---------------------------------------------------------------------------------------------- |
| `API_PORT`          | `3000`              | API e proxy Vite; inteiro de 1 a 65535; ausência usa 3000, valor inválido falha explicitamente |
| `POSTGRES_USER`     | `cherry_local`      | PostgreSQL local; obrigatório no Compose                                                       |
| `POSTGRES_PASSWORD` | `cherry_local_only` | Senha exclusivamente local de desenvolvimento; obrigatória no Compose                          |
| `POSTGRES_DB`       | `cherry`            | Banco local; obrigatório no Compose                                                            |
| `POSTGRES_PORT`     | `5432`              | Porta no host, vinculada a 127.0.0.1; altere se ocupada                                        |

A API lê `.env` da raiz pelo suporte nativo do Node; o Vite lê apenas `API_` para configurar seu proxy no servidor. Nenhuma credencial de banco é injetada no bundle web. Reinicie ambos os processos se alterar `API_PORT`. Variáveis já exportadas no terminal têm precedência sobre o arquivo.

### PostgreSQL

Imagem fixada em `postgres:18.7-bookworm`, versão estável e suportada da linha 18, compatível com a futura integração Prisma. O volume `cherry_postgres_data` monta `/var/lib/postgresql`, conforme a convenção da imagem PostgreSQL 18. Nenhum schema de domínio, tabela, migration, fixture ou ORM foi adicionado.

```sh
docker compose config --quiet
pnpm db:status
docker compose exec -T postgres pg_isready -U cherry_local -d cherry
docker compose exec -T postgres psql -U cherry_local -d cherry -c "SELECT 1 AS connection_check;"
pnpm db:down
```

Os comandos acima usam os nomes do exemplo; adapte-os se alterar usuário ou banco. `db:up` espera o health check ficar saudável. `db:down` encerra os serviços preservando o volume; não use `down -v` se quiser manter os dados. Credenciais e nome do banco são usados na primeira inicialização do volume: editar `.env` não modifica usuários de um banco existente. Não reutilize as credenciais locais em ambientes externos nem versione `.env`.

### Qualidade e builds

| Comando                             | Responsabilidade                                                              |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm lint`                         | ESLint 10, TypeScript recomendado, React Hooks e React Refresh; zero warnings |
| `pnpm format:check` / `pnpm format` | Verifica / aplica Prettier com LF                                             |
| `pnpm typecheck`                    | Configuração ESLint e ambos os apps com TypeScript strict, sem emissão        |
| `pnpm build`                        | Builds NestJS e Vite; saídas em `apps/api/dist` e `apps/web/dist`             |
| `pnpm test`                         | Testes pequenos de configuração, endpoint HTTP e cliente de health check      |
| `pnpm check`                        | Lint, formatação, tipagem, builds e testes                                    |
| `pnpm audit`                        | Consulta os avisos conhecidos das dependências                                |

Depois do build, `pnpm --filter @cherry/api start` executa a API compilada e `pnpm --filter @cherry/web preview` serve o frontend estático para inspeção. A comunicação entre eles nesse modo exige um proxy same-origin, ainda fora do escopo de infraestrutura desta entrega.

O TypeScript compartilhado permanece strict. A web usa ESM, JSX e resolução Bundler; a API usa NodeNext com CommonJS emitido pelo tipo padrão do pacote e decorators/metadata do NestJS. Não foram introduzidos aliases ou pacotes compartilhados sem consumidor.

Os testes usam o runner nativo do Node 24, sem dependências adicionais de testes. O teste do cliente importa TypeScript com type stripping; a API é testada após compilação para preservar decorators. A FND-09 continua responsável pela estratégia completa com Jest/Vitest, integração de domínio, E2E e CI. Ainda não há pipeline ou infraestrutura de produção.

O Prettier preserva a documentação histórica em `docs/`, `AGENTS.md`, os assets aprovados e o lockfile gerado, conforme a FND-02. Os arquivos das aplicações e o README entram nas verificações por padrão.

### Versões e decisões

| Grupo               | Versões exatas                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime e workspace | Node 24.24.0; pnpm 10.34.10                                                                                                            |
| Web                 | React / React DOM 19.3.1; Vite 8.4.4; plugin React 6.3.1; Tailwind / plugin Vite 4.3.5                                                 |
| API                 | NestJS common/core/platform-express 12.7.2; CLI 12.0.15; reflect-metadata 0.2.2; RxJS 7.8.2                                            |
| Tipos               | @types/node 24.19.5; @types/react 19.3.4; @types/react-dom 19.3.0                                                                      |
| Qualidade           | TypeScript 6.0.3; ESLint 10.17.0; @eslint/js 10.0.1; Prettier 3.10.3; typescript-eslint 8.76.0; React Hooks 7.1.1; React Refresh 0.5.8 |

Todas as dependências diretas estão fixadas e o lockfile registra as transitivas. TypeScript 6 e ESLint 10 foram preservados, sem downgrade. Os peers estritos e engines continuam habilitados. A CLI Nest 12.0.15 fixa minimatch 11.0.9, afetado pelo [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w); um override restrito a `@nestjs/cli>minimatch` aplica 11.0.13. Remova-o quando a CLI adotar um patch corrigido e a auditoria continuar limpa.

Referências oficiais: [React com Vite](https://react.dev/learn/build-a-react-app-from-scratch), [Vite 8](https://vite.dev/blog/announcing-vite8.html), [Tailwind com Vite](https://tailwindcss.com/docs/installation/using-vite), [NestJS](https://docs.nestjs.com/first-steps), [TypeScript](https://www.typescriptlang.org/tsconfig/), [ESLint flat config](https://eslint.org/docs/latest/use/configure/configuration-files), [PostgreSQL 18.7](https://www.postgresql.org/docs/18/release-18-7.html), [imagem PostgreSQL](https://hub.docker.com/_/postgres) e [compatibilidade Prisma 7](https://docs.prisma.io/docs/orm/v7/reference/supported-databases).

A próxima etapa é FND-04: definir Prisma, schema e migrations junto à API, com testes relevantes e sem duplicar a fonte do schema. Essa etapa só começa após revisão e aprovação da mantenedora.
