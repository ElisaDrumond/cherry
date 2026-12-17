# 01 — Product Vision

Estado: escopo MVP aprovado · revisão FND-01

## Propósito

A Cherry conecta planejamento estratégico, tático e operacional. O calendário é consequência de um plano, não o ponto de partida. O objetivo é dar clareza e autonomia sem incentivar produtividade tóxica.

**Proposta de valor:** crie projetos, organize planos de ação, defina pequenas tarefas e reserve tempo para realizá-las.

**Posicionamento:** Editorial Productivity. Tagline: The Art of Planning. Slogan: Grandes planos. Pequenos passos.

## Público inicial (hipóteses)

| Persona | Necessidade | Cenário |
|---|---|---|
| Profissional em desenvolvimento | Conciliar carreira, estudo e projetos pessoais | Reservar sessões semanais sem conflito com trabalho |
| Pessoa com múltiplos objetivos | Entender o que fazer hoje para avançar | Transformar objetivos anuais em tarefas recorrentes |
| Empreendedor individual | Coordenar iniciativas e prazos | Visualizar campanhas e entregas trimestrais |

MVP individual, sem colaboração em equipe. Validar público por entrevistas e uso real; personas não resultam de pesquisa já realizada.

## Jornada central

1. Criar um projeto com objetivo, prazo opcional e prioridade.
2. Definir um ou mais planos de ação.
3. Criar tarefas únicas ou recorrentes, estimar duração e definir prazos.
4. Visualizar tarefas disponíveis, escolher sessões no calendário e confirmar.
5. Sincronizar sessões com um calendário Cherry no Google Agenda.
6. Executar e marcar ocorrência como concluída na Cherry.
7. Revisar progresso e replanejar o restante.

## Princípios

- Valor independente de IA e da conexão Google.
- A pessoa controla as alterações e seus dados.
- Clareza antes de volume; não preencher todo o tempo livre.
- Um projeto pode ser organizado antes de existir qualquer evento.
- Progresso não é sinônimo de tempo ocupado.
- Interface editorial, acessível, responsiva e com cores funcionais distintas.

## Limites do MVP

Inclui planejamento individual, recorrências, agenda própria, integração Google, progresso básico e Meu Dia. Não inclui IA, equipes, marketplace, pagamentos, aplicativo nativo ou sincronização com outros provedores. Visão anual/trimestral faz parte da fase Execution; análises avançadas vêm depois.

## Hipóteses de sucesso (sem metas numéricas aprovadas)

Medir ativação (primeiro projeto + plano + tarefa), conversão de tarefa em sessão, conclusão por período, retorno semanal, frequência de conflitos e falhas de sincronização. Não coletar conteúdo das tarefas como telemetria. Validar se usuários conseguem planejar e executar sem recorrer a ferramentas paralelas.

## Gate do MVP — FND-01 (aprovado)

Release v0.3: pessoa entra por Google ou magic link, cria projeto/plano/tarefa (única ou recorrente), agenda uma ocorrência, vê a sessão em Meu Dia, conecta opcionalmente Google Calendar e acompanha sincronização; pode reagendar e concluir ocorrência na Cherry sem depender do fim do evento. Desconexão não apaga planejamento. Visão anual pode ser timeline simples; visões mensal/semanal/diária e revisão de conflitos são essenciais. Exportação básica, exclusão de conta, isolamento, acessibilidade e responsividade desde o MVP. Não inclui IA/Cleo funcional, colaboração, cobrança, aplicativo nativo, calendário de terceiros além do Google, templates avançados ou analytics avançado. Sem datas comprometidas. Critérios técnicos de saída no [roadmap](08-development-roadmap.md) e [testes](09-testing-strategy.md).
