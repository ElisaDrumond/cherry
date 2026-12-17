# 11 — AI Strategy · Cleo · Cherry Intelligence

Estado: proposta pós-MVP (fase 04). Provedor e modelo ainda não escolhidos.

## Capacidades

- Project Builder: transformar intenção em proposta de projeto.
- Action Plan: decompor objetivo em planos e tarefas, sugerir frequência e duração.
- Scheduler: sugerir distribuição dentro das janelas do usuário.
- Replanning: sugerir alternativas para atividades não executadas.
- Weekly Review: sintetizar indicadores já calculados pela aplicação.
- Capacity: sinalizar excesso de compromissos e oferecer alternativas.

## Princípio de arquitetura

LLM interpreta intenção e produz proposta estruturada; domínio valida regras; motor determinístico calcula recorrência, disponibilidade, conflitos e métricas; usuário aprova; serviço de aplicação executa comandos autorizados. O LLM não tem credenciais Google nem acesso direto ao banco.

```mermaid
flowchart LR
  U[Solicitação] --> C[Contexto mínimo]
  C --> L[LLM adapter]
  L --> V[Validador de schema e domínio]
  V --> R[Proposta revisável]
  R --> A[Aprovação explícita]
  A --> S[Serviços Cherry e outbox]
```

## Contrato ilustrativo

```json
{
  "proposalType":"CREATE_PROJECT",
  "project":{"title":"Aprender inglês","objective":"Melhorar conversação"},
  "plans":[{"title":"Prática oral","tasks":[{"title":"Conversação","estimateMinutes":40,"frequency":"WEEKLY","weekdays":[1,3,5]}]}],
  "assumptions":["Quatro horas disponíveis por semana"],
  "warnings":[]
}
```

A proposta é rascunho com ID, versão, expiração e estado (`DRAFT`, `APPROVED`, `REJECTED`, `EXPIRED`, `APPLIED`). Aprovação vinculada à versão revisada; revalidar disponibilidade e recursos antes de aplicar. Se a agenda mudou, pedir nova aprovação para ajustes materiais. Operações em lote idempotentes; registrar resultado e falhas por comando, sem ocultar aplicação parcial.

## Segurança, qualidade e custos

Tratar dados externos e conteúdo de tarefas como dados não confiáveis, não instruções para o agente. Minimizar contexto e nunca enviar tokens. Validar enum, limites, ownership, datas e duração; rejeitar ações fora do escopo. Definir cotas por plano, limite de tokens, timeout e métricas de custo por capacidade. Não prometer aconselhamento médico/financeiro ou decisões autônomas. Fallback manual sempre disponível.

Avaliar propostas com cenários de pouco tempo, conflito, recorrência, tarefas impossíveis, dados ausentes, mudanças simultâneas e tentativa de prompt injection. Metas: zero escrita não aprovada nos testes, zero referência a recursos de outra conta, validação de todos os comandos e feedback humano sobre utilidade. Não tratar texto persuasivo como evidência de planejamento correto.

## Identidade verbal

Cleo é a assistente da Cherry. Sua identidade é comunicação estratégica, objetiva, acolhedora, refinada e baseada em fatos, sem avatar humano ou síntese de voz obrigatórios. [Guia de identidade verbal](13-cleo-voice.md) é a fonte única para instruções de comportamento, exemplos e avaliações. Não simular pessoa real; não alegar ações realizadas sem confirmação. Avaliar tom separadamente da correção do plano, sem relaxar validações ou aprovação.
