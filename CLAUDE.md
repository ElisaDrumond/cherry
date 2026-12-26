# Cherry — diretrizes para o Claude Code

@AGENTS.md

As regras de arquitetura, código, testes, commits e Definition of Done estão no `AGENTS.md` e nos documentos que ele referencia. Este arquivo define apenas como conduzir o trabalho. Em caso de conflito, prevalecem os documentos canônicos; aponte a divergência em vez de escolher em silêncio.

## Desenvolvimento

- Priorize a entrega de funcionalidades, dentro da arquitetura, dos contratos e do design system existentes.
- Use Plan Mode em funcionalidades complexas: vários módulos, contratos, migrations ou decisões de produto em aberto.
- Evite abstrações prematuras e refatorações fora do escopo.
- Preserve o comportamento e o visual existentes, salvo mudança explicitamente aprovada.

## Qualidade

- Escreva testes proporcionais à complexidade e ao risco da alteração.
- Antes da entrega, execute as verificações relevantes: `pnpm check` por padrão e `pnpm test:database` quando houver impacto em persistência, API ou jornadas. Para incluir o navegador, defina `CHERRY_BROWSER_TESTS=1`.
- Corrija problemas de segurança, integridade de dados e regressões funcionais. Se a correção sair do escopo, avise antes.
- Registre melhorias não bloqueantes em [docs/technical-debt.md](docs/technical-debt.md), sem resolvê-las na mesma tarefa.
- Reserve refatorações abrangentes para branches próprias de manutenção.

## Revisão e eficiência

- Revise pontualmente o próprio diff antes de entregar. Esse é o procedimento padrão.
- Use subagents especializados somente quando a complexidade ou o risco justificar.
- Não execute auditorias paralelas abrangentes sem autorização.
- Não repita ciclos de revisão e correção por problemas não bloqueantes.
- Use plugins e skills de forma seletiva e proporcional à tarefa.

## Git

- Siga a [estratégia de branches e commits](docs/12-engineering-standards.md#git-e-revisão).
- Não faça push nem merge sem autorização explícita. A autorização vale somente para a ação aprovada.
- Preserve alterações locais que não pertençam à tarefa: não as descarte, formate ou inclua em commits.
