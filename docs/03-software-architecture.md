# 03 — Software Architecture

Estado: baseline FND-01 aprovada; detalhes de implementação e provas técnicas pendentes.

## Visão de componentes

```mermaid
flowchart TD
  U[Usuário] --> W[React Web / PWA futura]
  W --> A[NestJS REST API]
  A --> D[(PostgreSQL)]
  A --> O[Outbox transacional]
  O --> J[Worker de sincronização]
  J --> G[Google Calendar API]
  G --> H[Webhook HTTPS]
  H --> J
  A -. fase Intelligence .-> L[Adaptador de LLM]
```

Monólito modular com worker separado como processo, não como microserviço independente. API e worker compartilham módulos de aplicação e esquema de dados; comunicação durável via outbox. Redis/BullMQ somente se volume ou necessidades operacionais justificarem, sem substituir persistência transacional.

## Stack aprovada — versões a fixar

React + TypeScript + Vite + Tailwind CSS; NestJS + Prisma + PostgreSQL; FullCalendar (avaliar licença para recursos avançados), Vitest, Jest, Supertest, Playwright, Docker e GitHub Actions. pnpm workspaces e Node 24 LTS; versões exatas, hosting e provedor de autenticação serão fixados nas issues correspondentes da Foundation.

## Módulos

| Módulo | Responsabilidade |
|---|---|
| Identity | Contas, AuthIdentity, sessões, preferências, autenticação Google OIDC/magic link e autorização |
| Planning | Áreas, projetos, planos, tarefas e subtarefas |
| Recurrence | Geração idempotente de ocorrências e exceções |
| Scheduling | Disponibilidade, sessões, conflitos e calendário |
| Integrations | OAuth, adaptador Google, mapeamento, webhook e sync |
| Insights | Projeções de progresso, agregações e revisões |
| Intelligence | Propostas estruturadas de IA, validação e limites |
| Platform | Outbox, auditoria, observabilidade e jobs |

Cada módulo expõe serviços de aplicação; impedir dependências circulares. Controladores validam DTOs, serviços orquestram transações e domínio concentra invariantes. Adaptadores encapsulam APIs externas. Não compartilhar entidades ORM diretamente com frontend.

## Estrutura sugerida

```text
cherry/
  apps/
    web/src/{app,features,components,styles,lib}/
    api/src/modules/{identity,planning,recurrence,scheduling,integrations,insights}/
    worker/src/
  packages/
    contracts/
    ui/
  prisma/
  docs/
  .github/workflows/
  compose.yaml
  README.md
```

Monorepo é a organização inicial aprovada; avaliar simplicidade de deploy. Componentes UI não importam regras de persistência. Contratos compartilhados são versionados e validados em runtime no servidor.

## Fluxo de escrita de sessão

1. API autentica e verifica proprietário da ocorrência.
2. Valida intervalo, conflitos, versão e confirmação.
3. Transação grava sessão e evento de outbox.
4. Retorna representação local e estado `PENDING` se conectado, ou `LOCAL_ONLY` caso contrário.
5. Worker processa idempotentemente, atualiza mapeamento e estado `SYNCED` ou `FAILED`.
6. UI permite consulta e tentativa posterior. Não há transação distribuída com Google.

## Ambientes e operação

Local: Docker Compose para banco; variáveis de ambiente documentadas em `.env.example` sem segredos. CI: lint, typecheck, testes unitários, integração com banco isolado, build e migrations verificadas. Staging: OAuth e calendários de teste separados. Produção: TLS, migrações com plano de reversão, backups, alertas de fila e falhas OAuth. Separar clientes Google e credenciais por ambiente.

## Decisões pendentes

Implementação/provedor de identidade, mecanismo de sessão e serviço de e-mail (métodos aprovados: Google OIDC e magic link; Calendar separado), deploy, serviço de segredos, estratégia de sessão, ferramenta de observabilidade, necessidade de Redis e capacidade de infraestrutura. Não existe implementação validada nesta versão.

## Limites de identidade

Identity controla a identidade interna e sessão Cherry. Integrations controla consentimento e credenciais Calendar; nunca usa token de acesso Calendar como sessão. Identificar Google por `(issuer, subject)` após validação server-side; e-mail é contato, não chave de identidade externa. Magic links com token aleatório, digest persistido, expiração e consumo atômico; provedor gerenciado pode fornecer garantias equivalentes. Reautenticação para vincular/desvincular identidades. Separar credenciais por ambiente; avaliar clientes/projetos OAuth separados e testar efeitos de revogação cruzada no POC. O mecanismo de sessão e o provedor permanecem pendentes no [ADR-009](adr/009-authentication.md). Aplicar [padrões de engenharia](12-engineering-standards.md).

## Baseline aprovada FND-01

Implementação FND-04: `apps/api/prisma/schema.prisma` e migrations SQL são a fonte da persistência. `DatabaseModule` exporta um único provider `PrismaService` por aplicação NestJS, com adaptador PostgreSQL, teste de conexão na inicialização e encerramento do pool no shutdown. A API passa a exigir `DATABASE_URL` e PostgreSQL disponível ao iniciar; não executa migrations ou seed automaticamente. `/api/v1/health` mantém a resposta de liveness, sem consulta ao banco por requisição. Detalhes físicos e decisões pendentes no [modelo de domínio](04-domain-model.md).

Ver [revisão dos ADRs](adr/README.md). Monorepo pnpm com Node 24 LTS, Vite para web React e NestJS REST (Express padrão). Começar apenas com apps/web e apps/api quando FND-03 iniciar; criar packages/contracts, packages/ui, apps/worker e demais diretórios conforme necessidade comprovada. Prisma e migrations junto à API inicialmente; não manter duas fontes de schema. PostgreSQL via Docker Compose local. Sem Redis inicial. Web e API na mesma origem em produção, com proxy local para desenvolvimento; estratégia de hospedagem a definir. Fixar versões exatas, lockfile e interoperabilidade de módulos em FND-02/03, sem alegar validação prévia. A árvore acima representa evolução possível, não obrigação de criar pastas vazias.

## Organização frontend — refatoração pré-Planning (#35)

Estrutura por funcionalidade, sem diretórios antecipados para fases futuras:

```text
apps/web/src/
  main.tsx
  app/
    App.tsx
  features/
    auth/
      Authentication.tsx
      ConfirmEmailPanel.tsx
      SignInForm.tsx
      auth-api.ts
      email-cooldown.ts
      useAuthentication.ts
      useEmailCooldown.ts
    account/
      AccountMethods.tsx
      ConnectedDevices.tsx
    calendar/
      CalendarPoc.tsx
      calendar-poc-api.ts
  shared/
    api/
      health.ts
      http.ts
    layouts/
      Layout.tsx
    ui/
      Button.tsx
      Snackbar.tsx
    styles/
      styles.css
```

O entrypoint registra favicon e monta o app; App mantém a verificação de saúde, Authentication compõe as telas da sessão. useAuthentication orquestra bootstrap, polling, lock de ações, confirmação e operações de conta; useEmailCooldown controla apenas a janela de reenvio, sem trocar regras ou dados persistidos. Os componentes de login, confirmação, métodos e dispositivos recebem props e callbacks, sem fazer requisições diretamente. A POC de calendário conserva seu ciclo local e autorização separada. O cliente HTTP compartilhado preserva same-origin, no-store, validação de respostas nas features e tratamento de 401/403; não introduzir tokens no navegador. Importações com extensão .ts no cliente compartilhado permitem os testes nativos Node sem transpiler adicional (TypeScript noEmit). Shared não depende de features. As dependências de conta sobre tipos e formatação de autenticação são unidirecionais no nível dos módulos; não criar ciclos de execução.

Os tokens continuam em um único CSS, movido integralmente para shared/styles. SVGs permanecem em docs/brand e fontes em public/fonts. Não mudar DOM, seletores de teste, design ou contratos de API por reorganização. Criar pastas para Planning e Execution quando houver implementação real. A issue #26 continua separada; esta reorganização não completa suas funcionalidades.

Validação: manter unitários, integração, smoke Chrome, auditoria e CodeQL no CI obrigatório; testar pnpm dev no ambiente local Windows e fluxos já existentes antes de aceitar o PR. Sem migration ou alteração de .env.
