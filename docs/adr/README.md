# 12 — Architecture Decision Records

ADRs iniciais. Status: PROPOSED até revisão explícita; fundamentos de produto já aprovados constam no README principal.

| ADR | Decisão proposta | Alternativa | Consequência |
|---|---|---|---|
| ADR-001 | Monólito modular + worker | Microserviços | Menos operação; limites de módulos exigem disciplina |
| ADR-002 | React/TS, NestJS, Prisma, PostgreSQL | Outras stacks | Reuso de competências; versões a fixar |
| ADR-003 | Cherry dona de tarefas, Google de representação temporal compartilhada | Google como banco primário | Planejamento independente e conflitos explícitos |
| ADR-004 | Sessões independentes, não RRULE Google | Série externa espelhada | Controle de ocorrências e exceções; mais eventos externos |
| ADR-005 | Outbox transacional e sync idempotente | Escrita síncrona dupla | Consistência eventual e necessidade de worker |
| ADR-006 | LLM apenas sugere, domínio valida e usuário aprova | Agente autônomo | Mais controle e auditabilidade |
| ADR-007 | Calendário dedicado + freeBusy externo | Alterar calendário primário | Menor acesso e risco; conexão requer POC |
| ADR-008 | PostgreSQL inicialmente; Redis quando necessário | Redis obrigatório desde o início | Menor complexidade; monitorar throughput |

| [ADR-009](009-authentication.md) | Google OIDC + magic link; Calendar independente (Accepted quanto aos métodos) | Senhas próprias ou Google obrigatório | Provedor e sessão pendentes; vinculação segura necessária |

## Decisões abertas

- Provedor de identidade, envio de e-mail e estratégia de sessão (métodos aprovados em ADR-009).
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
