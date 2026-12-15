# Phase 34: Integrar o funil com a Agenda do vendedor - Context

**Gathered:** 2026-12-15
**Status:** Ready for planning

<domain>
## Phase Boundary

Tudo que o vendedor marcou como TAREFA na ficha/funil dos clientes precisa aparecer na Agenda atual (rota /agenda-2, menu "Agenda"). A quick task 261103-j1v já entrega as tarefas COM data (publicada em produção em 2026-12-14, commit c14fe37). Esta fase fecha as lacunas: tarefas SEM data e a sugestão de tarefa ao mover o cartão de etapa. Visitas de clientes ganhos ficam FORA (decisão do dono).

</domain>

<decisions>
## Implementation Decisions

- **D-01:** Tarefa aberta da ficha SEM `data_conclusao` entra na Agenda como item de HOJE (o dono quer obrigar o vendedor a olhar a tarefa e definir pelo menos uma data). Etiqueta visível "Sem data — defina uma" no item. Não conta como atrasada.
- **D-02:** Limite de 90 dias de atraso para tarefas abertas é MANTIDO (`LIMITE_DIAS_TAREFAS_ATRASADAS = 90`). Mais antigas ficam só na ficha do cliente.
- **D-03:** Visitas de clientes ganhos por frequência/dia fixo NÃO voltam à Agenda por enquanto (mantém Fase 33/AGD-16 e o piloto). Reavaliar quando o dono decidir o futuro das duas agendas.
- **D-04:** Data da reunião do cartão = usar o recurso de TAREFA que já existe (tipo de tarefa "Reunião"/similar com data). NENHUM campo novo no cartão e nenhuma migration para isso.
- **D-05:** Ao mover o cartão de etapa, o sistema apenas SUGERE ("quer marcar uma tarefa com data?"); o vendedor decide. Nada é criado automaticamente. NÃO se mexe em `mover_card_funil` (função mais crítica do funil).

- **D-06 (decidido pelo dono em 2026-12-15, OQ-2):** Tarefas de clientes PERDIDOS NÃO entram na Agenda (nem as sem data); ficam só na ficha. Vale para as leituras da Agenda e para o selo.
- **D-07 (OQ-3):** O Supervisor também recebe a sugestão ao mover cartão, igual ao vendedor (D-05 sem exceção por papel).
- **D-08 (OQ-4):** Ao mover para "1ª venda concluída" NÃO se sugere tarefa (exceção decidida pelo dono).
- **D-09 (OQ-5/OQ-6):** "Definir data" na Lista, no Dia e no diálogo do dia (não em Semana/Mês); concluir tarefa sem data pela Agenda só se desfaz na ficha.

### Claude's Discretion
- Como o item "sem data" é lido (leitura direta de `tarefas` como em j1v, sem migration) e como concluir/definir data ali.
- Texto/forma da sugestão ao mover etapa (diálogo simples, sem bloquear o movimento).
- LGPD: continuar só lendo da tabela `tarefas` (nada copiado), sem novos dados pessoais; selo do menu soma também as sem data de hoje.

</decisions>

<canonical_refs>
## Canonical References

- `.planning/quick/261103-j1v-tarefas-da-ficha-aparecem-na-agenda/` (PLAN + SUMMARY) — base já em produção.
- `lib/supabase/queries/agenda2Tarefas.ts`, `lib/agenda2/itens.ts` (LIMITE_DIAS_TAREFAS_ATRASADAS, mesclarAgenda2PorData), `app/actions/tarefas.ts` (toggleTarefa), `app/(app)/layout.tsx` (selo).
- `supabase/migrations/0002_clientes_and_funil.sql` (tabela `tarefas`, data_conclusao nullable).
- `.planning/phases/33-*/33-CONTEXT.md` (D-32..D-37, visitas de ganhos fora).
- `.planning/ROADMAP.md` Fase 34.

</canonical_refs>

<code_context>
## Existing Code Insights

- Leitura de tarefas filtra `.not("data_conclusao","is",null)` — é aí que as sem data ficam de fora.
- Mesclagem por data de duas listas já ordenadas; sem migration em j1v.
- Agenda atual = Agenda 2 renomeada (quick 261005-ei4); a antiga fica fora do menu.

</code_context>

<specifics>
- Pedido do dono: "tudo que eles marcaram como tarefas no funil precisa entrar na agenda".
- Cuidado: publicar j1v subiu os atrasados de 172 para ~235; as sem data de hoje também aumentam o dia de hoje.
</specifics>

<deferred>
## Deferred Ideas

- Visitas automáticas de clientes ganhos (frequência/dia fixo) — depende da decisão final Agenda atual x nova.
- Campo dedicado "Próxima reunião" no cartão — só se tarefa de tipo reunião não bastar.
- Botão para o vendedor limpar/descartar os próprios atrasados em massa.
</deferred>
