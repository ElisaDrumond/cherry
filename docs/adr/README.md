# 12 — Architecture Decision Records

Baseline FND-01 aprovada pela mantenedora em 16/12/2026. ADR-001 a ADR-011 aceitos quanto à direção registrada abaixo; decisões de implementação e POCs explicitamente pendentes não são consideradas validadas.

| ADR | Decisão de baseline | Alternativa | Consequência |
|---|---|---|---|
| ADR-001 | Monólito modular + worker | Microserviços | Menos operação; limites de módulos exigem disciplina |
| ADR-002 | React/TS + Vite, NestJS, Prisma, PostgreSQL | Outras stacks | Reuso de competências; versões a fixar |
| ADR-003 | Cherry dona de tarefas, Google de representação temporal compartilhada | Google como banco primário | Planejamento independente e conflitos explícitos |
| ADR-004 | Sessões independentes, não RRULE Google | Série externa espelhada | Controle de ocorrências e exceções; mais eventos externos |
| ADR-005 | Outbox transacional e sync idempotente | Escrita síncrona dupla | Consistência eventual e necessidade de worker |
| ADR-006 | LLM apenas sugere, domínio valida e usuário aprova | Agente autônomo | Mais controle e auditabilidade |
| ADR-007 | Calendário dedicado + freeBusy externo | Alterar calendário primário | Menor acesso e risco; conexão requer POC |
| ADR-008 | PostgreSQL inicialmente; Redis quando necessário | Redis obrigatório desde o início | Menor complexidade; monitorar throughput |
| [ADR-009](009-authentication.md) | Google OIDC + magic link; Calendar independente (Accepted quanto aos métodos) | Senhas próprias ou Google obrigatório | Provedor e sessão pendentes; vinculação segura necessária |

| ADR-010 | Monorepo pnpm workspaces; Node 24 LTS | Repositórios separados ou orquestrador adicional | Menor custo inicial, lockfile único; validar versões |
| ADR-011 | SPA web + REST same-origin em produção | SSR como arquitetura padrão | Menor complexidade para área autenticada; landing pública pode evoluir separadamente |

## Revisão Foundation — FND-01 (Accepted)

- ADR-001/002/010/011: monólito modular, frontend React/TypeScript/Vite/Tailwind, NestJS REST, Prisma/PostgreSQL e pnpm workspaces; Node 24 LTS com patch compatível e versões exatas fixadas em FND-02. Express padrão do NestJS; evitar troca sem evidência. Não criar pacotes compartilhados vazios, worker ou Redis até existir caso de uso. Frontend SPA e API sob mesma origem em produção; proxy local apenas para desenvolvimento. SSR não é necessário para o dashboard autenticado.
- ADR-003/004/005/007/008: Cherry é fonte das tarefas/ocorrências/sessões; Google é representação temporal; sessões independentes, calendário dedicado, outbox persistente e idempotência. POC valida permissões, conflito e reconexão antes da implementação definitiva. PostgreSQL primeiro; Redis opcional após medição.
- ADR-006: Cleo propõe, domínio valida e usuário aprova; implementação na fase 04, fora do MVP.
- ADR-009 já aceito quanto aos métodos. FND-05 escolhe provedor e estratégia de sessão mediante prova de Google/magic link, revogação, vinculação explícita, prevenção de merge automático e isolamento. Não criar autenticação própria por padrão. FND-05 não depende de serviços comerciais contratados antecipadamente.
- API REST com OpenAPI derivado dos DTOs. Frontend não importa Prisma nem módulos internos do backend. Para concorrência, proposta: versão explícita no payload e 409 quando divergir; confirmar no contrato de implementação. Banco e ambiente local via Docker Compose, deploy a decidir antes de staging. CI com lint, format check, typecheck, testes e build.
- Alternativas rejeitadas para esta proposta inicial: microserviços, Next.js/SSR como obrigação para área autenticada, Nx/Turborepo sem demanda, Redis obrigatório, GraphQL sem requisito e IA no MVP. Reavaliar com evidência, não por preferência isolada.
- Referências oficiais: [Node releases](https://nodejs.org/en/about/previous-releases), [Vite](https://vite.dev/guide/), [pnpm workspaces](https://pnpm.io/workspaces/), [NestJS](https://docs.nestjs.com/first-steps), [Prisma requirements](https://www.prisma.io/docs/orm/supported-versions). Compatibilidade de versões, módulos ESM/CJS e instalação reproduzível serão demonstradas em FND-02/03; consulta documental não equivale a teste.

Status: Accepted — baseline e escopo aprovados pela mantenedora em 16/12/2026. FND-02 pode iniciar; ADR-009 conserva status Accepted para métodos. A aprovação não substitui testes de compatibilidade, POC ou seleção de provedor. Sem credenciais, contratação ou código nesta entrega.

## Implementação de autenticação — FND-05

[ADR-012](012-authentication-provider.md): Better Auth 1.7.30, SMTP/Nodemailer e armazenamento secundário cifrado no PostgreSQL. Complementa ADR-009; seleção técnica delegada, sujeita à revisão da implementação. Credenciais Google e configuração SMTP de produção dependem da mantenedora.

## Sincronização Calendar — FND-08

[ADR-013](013-calendar-sync.md): refinamento aceito de ADR-003/005/007 para cursor incremental, reconstrução externa após 410, ID determinístico, reconciliação e ETag; POC real validada em 17/12/2026.

## Refinamento Planning — PLN-00

[ADR-014](014-planning-contracts.md): precisão civil de mês/dia, concorrência versionada e migrações incrementais de Planning. Regras de produto e direção técnica aprovadas pela mantenedora na PLN-00; implementação ainda não validada.

## Decisões abertas

- Serviço SMTP de produção, entregabilidade e operação de segredos (provedor e sessão definidos no ADR-012).
- Escopos OAuth mínimos efetivamente suficientes, verificação Google e renovação de canais.
- Horizonte de recorrência de 90 dias e política mensal em datas inexistentes.
- Política de edição de séries com sessões futuras e conflitos externos.
- Hospedagem, filas, observabilidade, metas de recuperação e retenção.
- Licenciamento do software, disponibilidade de marca/domínio e preços.
- Escolha do provedor/modelo de IA somente na fase 04.

## Modelo de ADR

```markdown
# ADR-NNN — Título
Status: Proposed | Accepted | Superseded | Rejected
Data: YYYY-MM-DD

## Contexto
Problema e restrições.

## Decisão
Alternativa escolhida e justificativa.

## Alternativas consideradas
Trade-offs das opções.

## Consequências
Custos, riscos, benefícios e mitigação.

## Evidência e revisão
POC, testes, responsáveis, condição de reavaliação.
```

Decisões devem ser aprovadas e registradas; mudanças importantes geram novo ADR que substitui o anterior, preservando o histórico.
