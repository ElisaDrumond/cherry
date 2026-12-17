# 03 — Software Architecture

Estado: proposta · ADRs pendentes de validação.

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

## Stack proposta

React + TypeScript + Tailwind CSS; NestJS + Prisma + PostgreSQL; FullCalendar (avaliar licença para recursos avançados), Vitest, Jest, Supertest, Playwright, Docker e GitHub Actions. Versões, hosting, provedor de autenticação e gerenciador de pacotes serão fixados em Foundation.

## Módulos

| Módulo | Responsabilidade |
|---|---|
| Identity | Contas, sessões, preferências e autorização |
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

Monorepo é opção inicial; avaliar simplicidade de deploy. Componentes UI não importam regras de persistência. Contratos compartilhados são versionados e validados em runtime no servidor.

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

Provedor de identidade (login separado da autorização Calendar), deploy, serviço de segredos, estratégia de sessão, ferramenta de observabilidade, necessidade de Redis e capacidade de infraestrutura. Não existe implementação validada nesta versão.
