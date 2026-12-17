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

## Pipeline CI — FND-09

O workflow [CI](../.github/workflows/ci.yml) executa em PRs para main, pushes na main e disparo manual. Runner Ubuntu 24.04, versão exata de Node e pnpm do package.json, dependências com lockfile congelado; ações de terceiros fixadas por SHA completo e token somente contents:read, sem credenciais persistidas no checkout. Sem cache inicialmente para simplificar a prova e sem segredos externos. Cancelar execuções anteriores da mesma ref; timeout de 30 minutos.

O job Quality and integration executa pnpm check (lint, Prettier, typecheck, build, testes unitários API/web) e pnpm test:database com CHERRY_BROWSER_TESTS=1 (PostgreSQL descartável via Docker, migrations, upgrade, integridade, seed, HTTP/auth e smoke Chrome). DATABASE_URL de geração não aponta para banco real; o runner de integração substitui essa configuração e cria credenciais descartáveis. Calendar POC desabilitada; Google e e-mail externos não são usados. Não copiar .env local nem cadastrar credenciais reais no CI. Nenhum deploy automático nesta fase.

### Política de merge e proteção

Após a primeira execução bem-sucedida, em Settings > Branches ou Rules > Rulesets, proteger main: exigir pull request, exigir status check Quality and integration (selecionar o contexto exibido pelo GitHub e origem GitHub Actions quando disponível), exigir branch atualizada antes do merge, bloquear force push e exclusão e aplicar a regra também à mantenedora sem bypass rotineiro. Não exigir aprovação de outra pessoa neste projeto individual; revisão da mantenedora e aprovação explícita de merge continuam obrigatórias. Não usar merge queue nesta fase. Não liberar falhas com continue-on-error ou desativação de testes.

Proteção configurada pela mantenedora e verificada em 17/12/2026 no [ruleset Protect main](https://github.com/ElisaDrumond/cherry/rules/29841859): ativo, default branch, sem bypass, PR obrigatório, zero aprovações, conversas resolvidas, somente merge commits, exclusão e force push bloqueados, check Quality and integration da integração GitHub Actions obrigatório e branch atualizada. A API de rulesets confirmou a configuração; o endpoint administrativo de branch protection clássico permanece inacessível ao conector (403). A primeira execução [50136255843](https://github.com/ElisaDrumond/cherry/actions/runs/50136255843) falhou ao iniciar Chrome após aprovação dos 33 testes de integração; o ajuste de sandbox/diagnóstico do commit 71a4748 foi validado pela execução [50138009882](https://github.com/ElisaDrumond/cherry/actions/runs/50138009882), integralmente aprovada. A configuração de bloqueio está comprovada; a observação empírica de um PR com check pendente/falho após ativação da regra deve ser registrada separadamente. Em caso de falha, consultar Actions > CI > Quality and integration, corrigir em commit atômico e repetir; não mascarar falhas. Referências: [workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax), [required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).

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
