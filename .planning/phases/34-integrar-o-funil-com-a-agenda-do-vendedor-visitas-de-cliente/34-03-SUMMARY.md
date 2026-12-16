---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
plan: 03
subsystem: funil
tags: [nextjs, react, vitest, tarefas, sugestao, lgpd]

requires:
  - phase: 34-02
    provides: adicionarTarefa validada (uuid + AAAA-MM-DD) antes do banco
provides:
  - "lib/funil/sugestaoTarefa.ts: SUGERIR_TAREFA_NA_ETAPA_FINAL (false, D-08), deveSugerirTarefa, MovimentoCartao, RegrasSugestaoTarefa"
  - "components/clientes/SugerirTarefaDialog.tsx: janela 'Quer marcar uma tarefa com data?' (tipo + data obrigatórios, Agora não / Marcar tarefa)"
affects: [34-05, 34-06]

tech-stack:
  added: []
  patterns:
    - "Regra de produto pura separada do componente grande (Kanban só fará a fiação no 34-05)"
    - "Casca + corpo remontado por key; efeito só faz setState dentro de then/catch com guarda de cancelamento"

key-files:
  created:
    - lib/funil/sugestaoTarefa.ts
    - components/clientes/SugerirTarefaDialog.tsx
    - tests/clientes/sugestao-tarefa-regra.test.ts
    - tests/clientes/sugerir-tarefa-dialog.test.tsx
  modified: []

key-decisions:
  - "D-07 (dono): a regra não recebe papel; vendedor e Supervisor recebem a sugestão igual"
  - "D-08 (dono): SUGERIR_TAREFA_NA_ETAPA_FINAL = false; entrar em '1ª venda concluída' não sugere"
  - "A janela reusa getTiposTarefa/adicionarTarefa da ficha; nenhuma ação, campo ou migration nova (D-04)"

patterns-established:
  - "Único ponto de gravação: só o clique em 'Marcar tarefa' chama adicionarTarefa"

requirements-completed: [D-05, D-04, D-07, D-08]

coverage:
  - id: D1
    description: "Regra pura: não sugere na mesma coluna nem ao entrar na etapa final (constante); sugere nos demais pares, sem dado de papel"
    requirement: "D-05, D-07, D-08"
    verification:
      - kind: unit
        ref: "tests/clientes/sugestao-tarefa-regra.test.ts"
        status: pass
    human_judgment: false
  - id: D2
    description: "Janela só grava com clique em 'Marcar tarefa', exige tipo e data, trava clique duplo, mensagens fixas, sem texto livre, qualquer tipo ativo"
    requirement: "D-05, D-04"
    verification:
      - kind: unit
        ref: "tests/clientes/sugerir-tarefa-dialog.test.tsx"
        status: pass
    human_judgment: false

duration: 15min
completed: 2026-12-16
status: complete
---

# Phase 34 Plan 03: Regra e janela da sugestão de tarefa Summary

**Regra pura `deveSugerirTarefa` (sem papel, sem etapa final) e janela `SugerirTarefaDialog` que pergunta "Quer marcar uma tarefa com data?" e só cria a tarefa com clique explícito, tipo e data obrigatórios e nenhum campo de texto livre; ainda não ligadas ao Kanban (34-05).**

## Performance

- **Duration:** 15 min
- **Tasks:** 2
- **Files:** 4 criados (2 de produção, 2 de teste), nenhum modificado

## Accomplishments

- Em linguagem simples: quando o cartão mudar de etapa, vai existir uma janelinha perguntando se o vendedor (ou o supervisor, como o dono decidiu) quer marcar uma tarefa com data. "Agora não" ou Escape não criam nada. Ao mover para "1ª venda concluída" a janela não aparece, também por decisão do dono. Não há campo para digitar texto, então não abre espaço para telefone ou documento.
- `lib/funil/sugestaoTarefa.ts`: `deveSugerirTarefa(movimento, regras?)` devolve false se origem = destino ou se o destino é a etapa final (enquanto a constante for false); true nos demais casos. O movimento tem só origem e destino.
- `components/clientes/SugerirTarefaDialog.tsx`: carrega os tipos ativos por `getTiposTarefa`, mostra Select de tipo e Popover/Calendar de data, e chama `adicionarTarefa(clienteId, tipoId, "AAAA-MM-DD")` em um único ponto, dentro do clique de "Marcar tarefa". Botão desabilitado sem tipo, sem data, salvando ou com tipos não carregados.

## Task Commits

1. **Tarefa 1: regra pura**
   - RED `fd95c78` — `test(34-03): add failing test for regra deveSugerirTarefa`
   - GREEN `1779f55` — `feat(34-03): regra pura deveSugerirTarefa sem papel e sem etapa final`
2. **Tarefa 2: janela**
   - RED `470c708` — `test(34-03): add failing test for SugerirTarefaDialog`
   - GREEN `3cd2ed1` — `feat(34-03): janela SugerirTarefaDialog (tipo + data, so grava com clique)` (inclui ajustes do próprio teste, ver abaixo)

## Decisões do dono aplicadas

- **D-07:** o Supervisor também recebe a sugestão. A regra não tem parâmetro, constante nem tipo de papel (teste lê o texto do arquivo e confirma que não há `callerRole`, os literais de papel nem `SUGERIR_TAREFA_PARA_SUPERVISOR`). A tarefa criada cai na Agenda do vendedor responsável; criar continua autorizado pela RLS de `tarefas`.
- **D-08:** `SUGERIR_TAREFA_NA_ETAPA_FINAL = false`, com comentário citando a decisão do dono. Teste prova que `{ naEtapaFinal: true }` é a única chave que muda esse resultado.

## Nota para o checkpoint 34-06 (OQ-1)

O tipo "Reunião" não existe nos tipos iniciais. O dono (Supervisor) precisa criá-lo em Configurações ANTES de conferir o Preview. Sem migration (D-04).

## Resultados de verificação

- `npx vitest run tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/sugerir-tarefa-dialog.test.tsx tests/clientes/etapa-adjacente.test.ts`: 3 arquivos, 27 testes, todos passando (9 da regra, 11 da janela, 7 de etapa-adjacente).
- `npx tsc --noEmit`: limpo. `npx eslint --max-warnings 0` nos 4 arquivos: limpo.
- Checagem de fonte do verify (`OK dialogo`): sem textarea, Input, console., dangerouslySetInnerHTML, router., window.location; exatamente um `await adicionarTarefa(`.
- `git diff --stat ee56da5 -- lib/funil/etapas.ts app/actions/funil.ts components/clientes/KanbanBoard.tsx`: vazio.
- Nenhum teste de RLS/banco real executado; nenhum `npm test`.

## Deviations from Plan

### Ajustes de teste (sem mudar o componente nem o plano)

**1. Caso "so-tipo" dividido em dois (so-tipo e so-data)** — 11 testes em vez de 10, para cobrir "só tipo" e "só data" separadamente.

**2. Seleção de opção do Select** — `fireEvent.click` sozinho não selecionou a opção na base-ui no jsdom para o caso "Reunião"; o helper `escolherTipo` passou a fazer `pointerDown` + `click`, o mesmo precedente de `tests/agenda2/agenda2-item-form.test.tsx`.

**3. Caso "esc"** — NÃO foi preciso trocar o caso: Escape funciona no jsdom (foco dentro do diálogo e `keyDown` no elemento ativo). A asserção confere só o primeiro argumento de `onOpenChange`, porque a base-ui chama `onOpenChange(false, detalhes)`.

Nenhuma regra de deviation 1-3 de código de produção aplicada.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None — T-34-09 (nada criado sem clique, data obrigatória), T-34-10 (sem texto livre), T-34-11 (botão travado enquanto salva) mitigadas e cobertas por teste; T-34-12 e T-34-13 aceitas como no plano.

## Self-Check: PASSED

- Arquivos: `lib/funil/sugestaoTarefa.ts`, `components/clientes/SugerirTarefaDialog.tsx`, `tests/clientes/sugestao-tarefa-regra.test.ts`, `tests/clientes/sugerir-tarefa-dialog.test.tsx` — existem.
- Commits: `fd95c78`, `1779f55`, `470c708`, `3cd2ed1` — presentes no `git log`.
- Não foi feito push (deploy é do orquestrador: staging antes de master).

---
*Phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente*
*Completed: 2026-12-16*
