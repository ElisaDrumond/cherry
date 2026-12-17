# cherry. — The Art of Planning

> Grandes planos. Pequenos passos.

Documentação de produto e engenharia · v0.2 · 16/12/2026

Cherry é um planejador pessoal que transforma projetos em planos de ação, tarefas e sessões de execução sincronizadas com o Google Agenda.

## Índice

| Documento | Conteúdo |
|---|---|
| [01 — Visão de produto](docs/01-product-vision.md) | Propósito, posicionamento, personas e escopo |
| [02 — PRD](docs/02-product-requirements.md) | Requisitos, prioridades e critérios de aceitação |
| [03 — Arquitetura](docs/03-software-architecture.md) | Módulos, stack, infraestrutura e fluxos |
| [04 — Domínio](docs/04-domain-model.md) | Entidades, estados, recorrência e regras |
| [05 — API](docs/05-api-specification.md) | Contratos REST e erros |
| [06 — Google Agenda](docs/06-google-calendar.md) | OAuth, disponibilidade, sincronização e conflitos |
| [07 — Design system](docs/07-design-system.md) | Brand board, tokens e componentes |
| [08 — Roadmap](docs/08-development-roadmap.md) | Fases, entregas e dependências |
| [09 — Testes](docs/09-testing-strategy.md) | Testes, cenários e qualidade |
| [10 — Segurança e privacidade](docs/10-security-privacy.md) | Proteção, consentimento, LGPD e operação |
| [11 — IA](docs/11-ai-strategy.md) | Capacidades, limites e validação |
| [12 — Engineering standards](docs/12-engineering-standards.md) | Convenções, qualidade e contribuição |
| [13 — Cleo](docs/13-cleo-voice.md) | Identidade verbal da assistente |
| [Brand assets](docs/brand/README.md) | Identidade e arquivos vetoriais |
| [ADRs](docs/adr/README.md) | Registro de decisões e pendências |

## Estado das decisões

- **Aprovado:** nome Cherry; estética Cherry sofisticada/editorial; fluxo projeto → plano de ação → tarefas diárias/semanais → Google Agenda; Google e magic link na Foundation; Cleo com identidade verbal, sem avatar obrigatório; padrões de engenharia; baseline arquitetural FND-01 e assets vetoriais aprovados pela mantenedora.
- **Baseline conceitual:** brand board e roadmap v1 apresentados e bem recebidos; ainda passíveis de refinamento na implementação.
- **Proposto:** detalhes de implementação da stack, provedor de identidade, regras detalhadas, contratos REST, freemium e critérios quantitativos de qualidade. Validar nas issues correspondentes.
- **Não implementado:** código, infraestrutura, credenciais Google, testes executados, autenticação funcional, registro de marca ou lançamento.

A documentação está em português; nomes de arquivos, identificadores de código e módulos em inglês. Nenhum prazo de entrega foi presumido.

## Como trabalhar com estes documentos

1. Revisar os ADRs e pendências antes de iniciar a implementação.
2. Criar issues pequenas ligadas a IDs de requisitos e critérios de aceitação.
3. Atualizar os documentos afetados no mesmo pull request que modifica contratos ou regras.
4. Não tratar exemplos e propostas como comportamento já implementado.

Revisão documental v0.2. Assets vetoriais aprovados para uso; validação técnica de integração, tamanhos e contraste ainda pendente; implementação ainda não iniciada. Licença e hospedagem ainda indefinidas.
