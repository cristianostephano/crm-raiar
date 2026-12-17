---
status: testing
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
source: [34-VERIFICATION.md]
started: 2026-12-17T14:20:00Z
updated: 2026-12-17T14:20:00Z
---

## Current Test

number: 1
name: Número (selo) ao lado de "Agenda", logado como VENDEDOR
expected: |
  O número ao lado de "Agenda" no menu é diferente de zero e igual aos itens pendentes
  (não concluídos) de "Hoje" + "Atrasado" da Agenda desse vendedor, incluindo os "Sem data".
  Clientes perdidos e encerrados não entram.
  Se o número for 0 (ou só as visitas manuais) enquanto a Agenda mostra tarefas pendentes
  do mesmo vendedor, a contagem falhou no banco: não é aceitável; aplicar o plano de ajuste
  descrito no 34-06-SUMMARY.md (duas contagens somadas no lugar do "or" único).
awaiting: user response

## Tests

### 1. Selo do menu, visão de vendedor
expected: O número ao lado de "Agenda" bate com "Hoje" + "Atrasado" pendentes do vendedor (incluindo "Sem data"); sem perdidos nem encerrados.
result: [pending]

### 2. "Definir data" na visão de vendedor
expected: Na Lista, na visão Dia e no diálogo do dia, clicar em "Definir data" num item "Sem data — defina uma" e escolher um dia leva o item para esse dia depois de recarregar. Nas grades de Semana e Mês o botão não aparece. Para o Supervisor o botão também não aparece (já visto: 0 botões).
result: [pending]

### 3. Sugestão ao mover cartão no Funil, com movimento real
expected: Ao mover um cartão de etapa (pelas setas e arrastando), como vendedor e como Supervisor, abre "Quer marcar uma tarefa com data?". "Agora não" não cria nada. Escolher tipo (por exemplo "Reunião", que já foi criado) e data cria a tarefa, que aparece na Agenda. Ao entrar em "1ª venda concluída" a janela NÃO abre. (Mover um cartão grava no banco real: usar um cliente de teste.)
result: [pending]

### 4. Perdidos e encerrados fora, ganhos dentro, em dados reais
expected: Tarefas abertas de um cliente marcado como Perdido ou Encerrado não aparecem na Agenda (Lista, calendário e selo). Tarefas abertas de cliente Ganho aparecem. Elas continuam visíveis na ficha do cliente.
result: [pending]

## Summary

total: 4
passed: 0
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps
