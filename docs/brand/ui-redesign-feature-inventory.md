# Inventário de funcionalidades do Cherry

27 de dez. de 2026 · @Elisa

## O que ainda não está no protótipo

Cinco itens que existem no repositório continuam fora do [protótipo](https://claude.ai/artifact/AHTXbN3aJYVYRj2KLdfKsL).

| Item | Por que ficou fora |
| --- | --- |
| Conflito de edição (o item mudou em outro lugar) | Falta desenhar a mensagem e o caminho para recarregar |
| Botão “Atualizar revisão” ao arquivar ou restaurar um plano | Faz parte do mesmo tratamento de conflito |
| Painel de teste do Google Agenda | Só aparece no ambiente de teste, não é uma tela do produto |
| Ícone oficial do Google no botão de entrada | A documentação pede o arquivo oficial, que não foi redesenhado |

O quinto item é o pedido de novo login antes de ações sensíveis na conta: falta desenhar a mensagem e a volta para a ação interrompida.

Antes desta rodada também faltavam a conta, as telas de acesso, os estados vazios, de carregamento e de erro, a paginação e a data de conclusão da tarefa. Todos já estão no protótipo.

## Funcionalidades existentes

Levantamento feito na versão e8394a5 do repositório.

| Parte do app | O que existe hoje | No protótipo |
| --- | --- | --- |
| Acesso | Entrada com Google ou link por e-mail, com espera entre envios | Sim |
| Acesso | Confirmar entrada, vincular e-mail, link indisponível, sessão encerrada, verificação de sessão | Sim |
| Acesso | Novo login exigido antes de ações sensíveis | Não |
| Conta | E-mail da conta e sair | Sim |
| Conta | Métodos de entrada: vincular e remover, mantendo ao menos um | Sim |
| Conta | Dispositivos conectados: ver e revogar sessões | Sim |
| Áreas | Criar, editar, escolher cor, reordenar | Sim |
| Áreas | Arquivar, restaurar e excluir (somente sem projetos) | Sim |
| Áreas | Filtro por ativas, arquivadas ou todas | Sim |
| Projetos | Lista e cards, com filtros de área e situação | Sim |
| Projetos | Criar, editar, arquivar e restaurar | Sim |
| Projetos | Excluir digitando o título | Sim |
| Projetos | Quantidade de planos vinculados | Sim |
| Planos de ação | Lista no projeto, com filtro de arquivados e reordenação | Sim |
| Planos de ação | Tela própria, criar, editar, arquivar e restaurar | Sim, sem “Atualizar revisão” |
| Tarefas e Inbox | Criar, editar, arquivar e restaurar (não há exclusão) | Sim |
| Tarefas e Inbox | Estados e transições, com data de conclusão | Sim |
| Tarefas e Inbox | Checklist com até 50 itens | Sim |
| Tarefas e Inbox | Filtros e confirmação quando há sessões futuras | Sim |
| Geral | Páginas de 25 itens | Sim |
| Geral | Avisos temporários, carregamento, erro e listas vazias | Sim |
| Geral | Somente leitura em itens arquivados | Sim |
| Geral | Aviso de falta de conexão | Sim |
| Geral | Conflito de edição | Não |
| Integrações | Teste do Google Agenda | Não |

## Propostas futuras

O protótipo marca com contorno tracejado o que o app ainda não tem.

| Proposta | Situação no repositório |
| --- | --- |
| Total de tarefas, concluídas, pendentes e progresso em projetos e planos | Previsto na PLN-09, ainda não implementado. Hoje só existe a quantidade de planos |
| Data de criação da conta, último login e fuso horário | Os dados já são devolvidos pela API, mas não aparecem na tela |
| Linha do tempo, calendário e Cleo | Previstos, aparecem apenas como “Em breve” |

No cálculo proposto, pendentes somam “A fazer” e “Em andamento”. Tarefas canceladas e arquivadas ficam fora do total e do percentual. A regra para tarefas recorrentes ainda precisa ser definida, porque depende de um período.

## Mudanças de interação para decidir

Estas mudanças são propostas minhas e não existem hoje. Aprovar o protótipo inclui aprová-las, a menos que alguma seja recusada.

- Captura rápida de tarefa, com “Mais detalhes” para abrir o formulário completo
- Rascunho guardado ao fechar a captura rápida, separado por plano e pela Inbox
- Pergunta antes de descartar um formulário preenchido
- Confirmação antes de remover um método de entrada ou revogar uma sessão (hoje a ação é imediata)
- Projetos de cada área listados na página de Áreas
- “Mover para cima” e “Mover para baixo” no menu, para reordenar sem arrastar
- Opções visíveis para área, status e prioridade, no lugar de listas suspensas
- Calendário dentro do formulário
- Mensagem de conexão em linguagem comum: “Sem conexão com o Cherry. Verifique sua internet e recarregue a página.”
