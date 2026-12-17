# 12 — Cherry Engineering Standards

Estado: diretrizes aprovadas como baseline; detalhes de ferramentas/branch protection dependem da Foundation.

## Princípios
SOLID (especialmente SRP), KISS, DRY quando houver duplicação real, YAGNI, alta coesão, baixo acoplamento, separação de responsabilidades e composição quando adequada. Toda abstração precisa justificar sua existência. Não criar wrappers, interfaces, arquivos, dependências ou camadas especulativas; não impor limite arbitrário de linhas. Manter código relacionado próximo e extrair quando houver responsabilidade ou complexidade distinta. Remover código morto, imports, comentários obsoletos e dependências sem uso. Não criar utils genérico. Comentários explicam motivos e invariantes, não repetem o código.

## Convenções
Código, commits, branches e identificadores em inglês; documentação de produto em português. camelCase para funções/variáveis, PascalCase para classes/tipos/componentes, UPPER_SNAKE_CASE para constantes globais, booleanos is/has/can; hooks use*, handlers handle*. NestJS: project.service.ts e *.spec.ts; React: ProjectCard.tsx; demais casos seguem guias oficiais e ferramentas adotadas. TypeScript strict; evitar any, assertions inseguras e supressões; unknown e validação de fronteira quando apropriado. Sem padrão global que contrarie convenções de uma tecnologia.

## Arquitetura
Monólito modular proposto; limites por responsabilidade. React: apresentação, composição e estado de UI separados de I/O e regras; controllers validam/adaptam HTTP; serviços orquestram casos de uso e domínio preserva invariantes; Prisma não vaza entidades para frontend. Evitar dependência circular. Adapter para integrações, DI do NestJS, Strategy para variações reais, Repository apenas quando agregar valor, Outbox para escrita externa confiável; demais padrões introduzidos quando problema concreto justificar. ADR para decisão arquitetural material, com trade-offs e evidência. Não adicionar microserviços por antecipação.

## Qualidade
Validar dados no servidor; contratos tipados e validação runtime. Erros explícitos, mapeamento consistente, logs estruturados sem segredos, retry idempotente e limitado. Autorizar por proprietário e testar cross-user. Configuração por ambiente e .env.example sem segredos. Avaliar dependências por necessidade, licença, manutenção, tamanho e segurança; lockfile versionado. Consultas sem N+1 evitável; medir antes de otimizar. Datas civis, instantes e timezone explícitos; recorrência e sync determinísticos e concorrência testada. Migrations versionadas e rollback/forward-fix avaliados; constraints e transações quando necessárias. Acessibilidade AA como meta, teclado, contraste, redução de movimento e responsividade. Internacionalização preparada sem antecipar idiomas. Atualizar docs e testes no mesmo PR de mudança de comportamento.

## Git e revisão
Uma issue com critérios verificáveis; branches curtas feat/, fix/, refactor/, docs/, chore/; main protegida quando configurada; sem develop inicial. Conventional Commits em inglês (feat, fix, refactor, docs, test, chore, style, perf, ci; style apenas formatação sem mudança de significado). Ex.: feat(planning): add project creation. Commits pequenos e coesos; evitar refatoração alheia. PR descreve objetivo, issue, alterações, testes realmente executados, riscos e migrações. Revisão e CI antes de merge; não alegar proteção/CI já configurados.

### Política obrigatória de commits atômicos

- Planejar a divisão da implementação em mudanças lógicas relacionadas. Issues com múltiplas responsabilidades ou etapas independentes não devem ser concentradas em um único commit; uma mudança realmente indivisível pode ter um único commit, com justificativa. Não impor quantidade mínima artificial.
- Cada commit representa uma intenção identificável e agrupa código, configuração, testes, documentação e lockfile diretamente necessários à mesma mudança. Separar funcionalidades, infraestrutura, refatorações, testes e documentação quando forem alterações independentes; não separar por arquivo nem deixar dependências ou testes essenciais para um commit posterior.
- Manter cada commit tecnicamente consistente, revisável e, na medida aplicável, compilável e validado. Revisar o diff staged e executar as verificações relevantes antes de commitar; registrar verificações não executadas e suas razões. Evitar mudanças alheias à issue.
- Utilizar Conventional Commits em inglês, com escopo coerente e descrição específica. Exemplos ilustrativos: `feat(web): initialize React application`, `feat(api): initialize NestJS application`, `chore(database): configure PostgreSQL container`, `docs(setup): document local development`.
- Preservar a sequência de commits significativos ao abrir o PR; não compactar toda a issue em um único commit por conveniência. Preferir merge que preserve o histórico quando autorizado; não fazer force push ou reescrever commits publicados sem autorização.
- No PR e relatório final, listar hashes, mensagens, responsabilidade e validações relevantes. A revisão deve considerar também a qualidade da divisão dos commits.

## Definition of Done
- Critérios de aceitação demonstrados; escopo respeitado.
- Responsabilidades, nomes, dependências e arquivos revisados; sem código morto.
- Testes relevantes (unitário/integração/E2E), cenários de erro e borda; lint, typecheck e build passam.
- Segurança, autorização, acessibilidade e responsividade avaliadas conforme escopo.
- Contratos, migrations, compatibilidade e documentação atualizados quando aplicável.
- Commits atômicos e semanticamente organizados conforme política de Git; PR revisado; evidências e limitações explícitas. Não mascarar falhas desabilitando testes/regras.
- Sem testes possíveis: declarar não executados e justificar; não declarar concluído se critério obrigatório não cumprido.

## Agentes de IA
Ler AGENTS.md e documentos relevantes; inspecionar implementação e padrões existentes; executar apenas escopo autorizado. Não inventar requisitos, criar infraestrutura prematura, alterar contratos silenciosamente, instalar dependências sem justificativa ou afrouxar verificações. Relatar arquivos, testes de fato executados, decisões e pendências. Propor ADR para mudanças relevantes e pedir aprovação quando necessário.

## Fontes de convenções
Consultar documentação oficial na versão adotada: [React](https://react.dev/learn), [TypeScript](https://www.typescriptlang.org/docs/), [NestJS](https://docs.nestjs.com/), [Prisma](https://www.prisma.io/docs), [Tailwind](https://tailwindcss.com/docs), [Google Calendar](https://developers.google.com/workspace/calendar/api/guides/overview), [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/). Fixar versões e regras executáveis em FND-02/FND-09.
