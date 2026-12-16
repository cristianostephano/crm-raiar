---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
plan: 04
subsystem: agenda
tags: [nextjs, react, vitest, agenda2, tarefas, popover, calendar]

requires:
  - phase: 34-01
    provides: Agenda2TarefaInfo.semData e ROTULO_SEM_DATA (item sem data lido como "hoje", nunca atrasado)
  - phase: 34-02
    provides: atualizarDataTarefa validada (uuid + AAAA-MM-DD) antes do banco
provides:
  - "Agenda2ItemRow: etiqueta data-slot=agenda2-sem-data no lugar da data e gatilho data-slot=agenda2-definir-data (Popover + Calendar), prop onDefinirData(data)"
  - "Agenda2CalendarioDia e Agenda2Calendario: prop onDefinirData(item, data) repassada à visão Dia e ao diálogo do dia"
  - "Agenda2List: handleDefinirData(item, data) chamando atualizarDataTarefa e recarregando a Agenda"
affects: [34-06]

tech-stack:
  added: []
  patterns:
    - "Cartão apresentacional recebe só o callback (data: Date); quem renderiza (Agenda2List) grava e recarrega"
    - "Botão de escrita escondido por podeAlterar é reflexo visual; a fronteira continua sendo a RLS"

key-files:
  created: []
  modified:
    - components/agenda2/Agenda2ItemRow.tsx
    - components/agenda2/Agenda2CalendarioDia.tsx
    - components/agenda2/Agenda2Calendario.tsx
    - components/agenda2/Agenda2List.tsx
    - tests/agenda2/agenda2-item-row.test.tsx
    - tests/agenda2/agenda2-calendario-dia.test.tsx
    - tests/agenda2/agenda2-list.test.tsx
    - tests/agenda2/agenda2-calendario-integracao.test.tsx

key-decisions:
  - "D-09 (dono, 2026-12-15): 'Definir data' existe na Lista, na visão Dia e no diálogo do dia; as grades resumidas de Semana e Mês não ganham o botão"
  - "D-09 (dono): concluir tarefa sem data pela Agenda a tira da Agenda na recarga; desfazer essa conclusão fica só na ficha do cliente (nenhum 'Desmarcar' novo)"
  - "Escolha de discrição: o calendário de 'Definir data' deixa escolher qualquer dia, igual ao da ficha"
  - "Erro ao definir a data mostra a mensagem fixa MSG_SALVAR_FALHOU, sem eco de dado"

patterns-established:
  - "Mesma ação para o mesmo gesto: 'Definir data' da Agenda e da ficha chamam atualizarDataTarefa"

requirements-completed: [D-01, D-09]

coverage:
  - id: D1
    description: "Cartão de tarefa sem data mostra 'Sem data — defina uma' no lugar da data, nunca triângulo nem borda vermelha de atraso; tarefa com data e visita manual sem mudança"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-item-row.test.tsx#Agenda2ItemRow — tarefa sem data (Fase 34, D-01)"
        status: pass
    human_judgment: false
  - id: D2
    description: "'Definir data' só para tarefa sem data e só com podeAlterar; Supervisor vê a etiqueta mas não o botão; desabilitado enquanto salva"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-item-row.test.tsx#supervisor / salvando / botao"
        status: pass
      - kind: unit
        ref: "tests/agenda2/agenda2-calendario-dia.test.tsx#Definir data (Fase 34, D-01)"
        status: pass
    human_judgment: false
  - id: D3
    description: "Na Lista e na visão Dia, escolher o dia grava pela MESMA ação da ficha (atualizarDataTarefa(id cru, AAAA-MM-DD)) uma vez e recarrega; falha mostra alerta fixo; nenhuma ação manual é chamada"
    requirement: "D-01, D-09"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-list.test.tsx#Agenda2List — tarefa sem data (Fase 34, D-01)"
        status: pass
      - kind: unit
        ref: "tests/agenda2/agenda2-calendario-integracao.test.tsx#dia-definir-data"
        status: pass
    human_judgment: false
  - id: D4
    description: "Aparência da etiqueta (cor âmbar) e o fluxo completo no navegador (clicar, escolher o dia, item migrar de dia) na staging"
    verification: []
    human_judgment: true
    rationale: "Aparência e fluxo real só se confirmam no Preview da staging (roteiro do plano 34-06)"

duration: 14min
completed: 2026-12-16
status: complete
---

# Phase 34 Plan 04: Etiqueta "Sem data" e botão "Definir data" na Agenda Summary

**O cartão da Agenda mostra "Sem data — defina uma" no lugar da data (nunca como atrasado) e, para o vendedor, um botão "Definir data" que grava pela mesma ação da ficha e recarrega a Agenda, na Lista, na visão Dia e no diálogo do dia.**

## Performance

- **Duration:** 14 min
- **Started:** 2026-12-16T21:19:00Z
- **Completed:** 2026-12-16T21:33:00Z
- **Tasks:** 3
- **Files modified:** 8 (4 de produção, 4 de teste)

## Accomplishments

- Em linguagem simples: a tarefa sem data aparece em "Hoje" com um aviso âmbar "Sem data — defina uma". O vendedor clica em "Definir data", escolhe o dia e a tarefa vai para o dia certo, sem abrir a ficha. O supervisor vê o aviso, mas quem define a data é o vendedor.
- `Agenda2ItemRow`: etiqueta no lugar da data, sem triângulo nem borda vermelha; gatilho "Definir data" (mesmo par Popover+Calendar da ficha) só quando `semData && podeAlterar && onDefinirData`, desabilitado enquanto salva. O componente continua sem importar Server Action.
- `Agenda2CalendarioDia` e `Agenda2Calendario`: nova prop `onDefinirData(item, data)` repassada ao cartão na visão Dia e no diálogo do dia (exatamente 2 repasses). Semana e Mês, leitura do período e `app/actions/agenda2.ts` não foram tocados.
- `Agenda2List`: `handleDefinirData` copia a estrutura de `handleAlternarTarefa` e chama `atualizarDataTarefa(item.tarefa.tarefaId, format(data, "yyyy-MM-dd"))`; recarrega em sucesso e mostra `MSG_SALVAR_FALHOU` em erro ou exceção. Nenhum `useEffect` a mais (1, igual ao commit ee56da5).

## Decisão do dono D-09 aplicada

- **Onde "Definir data" aparece:** Lista, visão Dia e diálogo do dia (aberto pela Semana/Mês, que usa o mesmo cartão completo). As fichas resumidas de Semana e Mês continuam sem o botão.
- **Desfazer conclusão:** "Concluir" numa tarefa sem data a tira da Agenda na recarga (só as sem data ABERTAS são lidas). Desfazer fica só na ficha do cliente; nenhum "Desmarcar" novo foi criado para ela. Registrado no comentário do `Agenda2List`.

## Task Commits

1. **Tarefa 1: cartão com etiqueta e botão**
   - RED `dad6af2` — `test(34-04): add failing test for etiqueta Sem data e botao Definir data no cartao` (4 casos vermelhos)
   - GREEN `a20580f` — `feat(34-04): cartao mostra Sem data - defina uma e botao Definir data`
2. **Tarefa 2: calendário repassa "Definir data"**
   - RED `be315a0` — `test(34-04): add failing test for repasse de Definir data na visao Dia` (1 caso vermelho)
   - GREEN `f386c63` — `feat(34-04): calendario repassa Definir data na visao Dia e no dialogo do dia`
3. **Tarefa 3: Agenda2List grava a data e recarrega**
   - RED `d0dd5e0` — `test(34-04): add failing tests for Definir data na Lista e na visao Dia` (3 casos vermelhos)
   - GREEN `edf06f1` — `feat(34-04): Agenda2List grava a data da tarefa sem data e recarrega`

**Plan metadata:** commit `docs(34-04)` separado, feito depois deste arquivo.

## Files Created/Modified

- `components/agenda2/Agenda2ItemRow.tsx` — `onDefinirData`, `ROTULO_SEM_DATA`, etiqueta `agenda2-sem-data`, gatilho `agenda2-definir-data`, `mostraAtraso` ignora `semData`, comentário da Fase 34.
- `components/agenda2/Agenda2CalendarioDia.tsx` — prop e repasse ao cartão.
- `components/agenda2/Agenda2Calendario.tsx` — prop e dois repasses (visão Dia e diálogo do dia).
- `components/agenda2/Agenda2List.tsx` — `handleDefinirData`, imports de `atualizarDataTarefa` e `format`, repasse à Lista e ao calendário.
- `tests/agenda2/agenda2-item-row.test.tsx`, `agenda2-calendario-dia.test.tsx`, `agenda2-list.test.tsx`, `agenda2-calendario-integracao.test.tsx` — casos novos (5 + 3 + 4 + 1).

## Mudanças só de dublê em testes antigos

Nos dois `vi.mock("@/app/actions/tarefas", ...)` (`agenda2-list.test.tsx` e `agenda2-calendario-integracao.test.tsx`) foi ACRESCENTADA apenas a linha `atualizarDataTarefa: vi.fn(),`. Nenhuma asserção antiga mudou. Em `agenda2-list.test.tsx` também entraram um import (`atualizarAgenda2Item`, já presente no dublê de `@/app/actions/agenda2`) e a constante `mockedAtualizar`, usados só pelo caso novo "definir-data".

## Resultados de verificação

- `npx vitest run` nos 7 arquivos (item-row, calendario-dia, calendario, calendario-mes, calendario-semana, list, calendario-integracao): **7 arquivos, 143 testes, todos passando**.
- `npx tsc --noEmit`: limpo. `npx eslint --max-warnings 0` nos 8 arquivos do plano: limpo.
- Guardas: 2 ocorrências de `onDefinirData={onDefinirData}` em `Agenda2Calendario.tsx`; nenhum diff em `Agenda2CalendarioMes.tsx`, `Agenda2CalendarioSemana.tsx`, `app/actions/agenda2.ts`, `supabase/`, `components/agenda/` nem `app/actions/funil.ts`. (`app/actions/tarefas.ts` aparece no diff desde ee56da5, mas é do plano 34-02, não deste.)
- Nenhum teste de RLS ou de banco real foi executado (regra do dono).

## Decisions Made

- Ver `key-decisions` no cabeçalho.
- Depois de escolher o dia, o calendário do cartão continua aberto até o item sair da tela na recarga (mesmo comportamento da ficha). Em falha, o vendedor pode escolher o dia de novo sem reabrir.

## Deviations from Plan

None - plan executed exactly as written. (Ajuste só de teste durante a escrita: o caso "definir-data-erro" clica de novo no dia com o calendário já aberto, em vez de reabrir o gatilho, porque o gatilho fecha o calendário se clicado de novo.)

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None - nenhuma superfície nova além da prevista no `<threat_model>` (T-34-14..T-34-17). A data sai formatada `yyyy-MM-dd` do navegador e é revalidada no servidor (34-02); a mensagem de erro é fixa; nada é registrado em log; nenhum dado pessoal novo.

## LGPD / minimização

Nenhuma coluna nova, nenhum campo novo, nenhum `console.*`, nenhuma cópia de dado. O cartão só exibe o que a leitura já trazia (nome do cliente PJ, tipo da tarefa). A autorização continua na RLS; `podeAlterar` apenas esconde o botão.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- A tela já cobre o "defina uma" do D-01. O plano 34-06 deve conferir no Preview da staging: etiqueta âmbar, "Definir data" na Lista/Dia/diálogo do dia, item migrando para o dia escolhido, Supervisor sem o botão e "Concluir" de tarefa sem data tirando-a da Agenda.
- Não foi feito push (deploy é do orquestrador: staging antes de master).

## Self-Check: PASSED

- Arquivos: os 4 componentes e os 4 testes listados em `key-files` — existem.
- Commits: `dad6af2`, `a20580f`, `be315a0`, `f386c63`, `d0dd5e0`, `edf06f1` — presentes no `git log`.

---
*Phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente*
*Completed: 2026-12-16*
