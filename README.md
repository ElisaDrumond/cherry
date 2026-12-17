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
- **Não implementado:** aplicações, infraestrutura, credenciais Google, testes de aplicação, autenticação funcional, registro de marca ou lançamento. A base de ferramentas está descrita na seção de desenvolvimento.

A documentação está em português; nomes de arquivos, identificadores de código e módulos em inglês. Nenhum prazo de entrega foi presumido.

## Como trabalhar com estes documentos

1. Revisar os ADRs e pendências antes de iniciar a implementação.
2. Criar issues pequenas ligadas a IDs de requisitos e critérios de aceitação.
3. Atualizar os documentos afetados no mesmo pull request que modifica contratos ou regras.
4. Não tratar exemplos e propostas como comportamento já implementado.

Revisão documental v0.2. Assets vetoriais aprovados para uso; validação técnica de integração, tamanhos e contraste ainda pendente. Licença e hospedagem ainda indefinidas.

## Desenvolvimento — FND-02

A base de ferramentas está configurada; as aplicações serão inicializadas na FND-03. Não há frontend, API, banco, testes de aplicação ou pipeline nesta etapa.

Use Node.js **24.24.0** (LTS, registrado em `.node-version`) e pnpm **10.34.10** (registrado em `packageManager`). Ative essa versão do Node no gerenciador de sua preferência. Com Corepack disponível, execute `corepack enable`; alternativamente, instale `npm install --global pnpm@10.34.10`. Confirme `node --version` e `pnpm --version` antes de instalar.

```sh
pnpm install --frozen-lockfile
pnpm check
```

No PowerShell com execução de scripts bloqueada, use `npm.cmd` e `pnpm.cmd`. Não é necessário alterar a política de execução do sistema.

Não há variáveis de ambiente necessárias nesta etapa. `.env.example` documenta essa condição; não é preciso criar `.env`. Adicione variáveis apenas junto dos consumidores e nunca versione segredos.

| Comando             | Verificação                                                              |
| ------------------- | ------------------------------------------------------------------------ |
| `pnpm lint`         | ESLint com zero warnings nos arquivos JavaScript/TypeScript              |
| `pnpm format:check` | Formatação dos arquivos abrangidos pelo Prettier                         |
| `pnpm format`       | Aplica a formatação nesses arquivos                                      |
| `pnpm typecheck`    | TypeScript strict sobre `eslint.config.mjs`, com `checkJs` e sem emissão |
| `pnpm check`        | Executa lint, formatação e tipagem em sequência                          |

O workspace inclui os padrões `apps/*` e `packages/*`, sem diretórios vazios. A configuração compartilhada `tsconfig.base.json` mantém apenas opções comuns; resolução de módulos, bibliotecas, emissão e decorators das aplicações serão definidos na FND-03. O arquivo ESLint usa ESM explícito (`.mjs`), sem impor ESM à futura API NestJS. O preset recomendado de TypeScript será aplicado aos arquivos TypeScript quando existirem; regras de React e configurações específicas dos apps pertencem à FND-03.

As dependências de desenvolvimento são exatas: `@eslint/js` 10.0.1, ESLint 10.17.0, Prettier 3.10.3, TypeScript 6.0.3 e `typescript-eslint` 8.76.0. TypeScript 6.0.3 respeita a faixa suportada pelo typescript-eslint (`>=4.8.4 <6.1.0`); não atualizar isoladamente para TypeScript 7. Não há dependências de runtime. O lockfile registra as dependências transitivas; `saveExact`, peers estritos e `engine-strict` preservam as restrições de instalação.

O Prettier mantém seus padrões oficiais, com finais de linha LF. `.prettierignore` preserva a documentação preexistente em `docs/`, `AGENTS.md`, os assets aprovados e o lockfile gerado. Esses arquivos continuam sujeitos à revisão; novas aplicações e configurações entram na formatação por padrão.

Build e testes unitários, de integração e E2E não são executáveis sem as aplicações. A FND-03 deverá estender a configuração strict e incluir os projetos reais na tipagem; a FND-09 deverá configurar os testes e a execução no CI. Não há scripts simulando essas verificações. A evidência de build em CI indicada no roadmap permanece pendente para essas etapas.

Referências oficiais: [Node releases](https://nodejs.org/en/about/previous-releases), [pnpm 10](https://pnpm.io/10.x/installation), [workspaces](https://pnpm.io/10.x/workspaces), [ESLint flat config](https://eslint.org/docs/latest/use/configure/configuration-files), [compatibilidade typescript-eslint](https://typescript-eslint.io/users/dependency-versions/), [TypeScript strict](https://www.typescriptlang.org/tsconfig/strict.html) e [Prettier](https://prettier.io/docs/install).
