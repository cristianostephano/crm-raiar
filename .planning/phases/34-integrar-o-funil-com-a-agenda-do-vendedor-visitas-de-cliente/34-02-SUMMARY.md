---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
plan: 02
subsystem: agenda
tags: [nextjs, server-actions, zod, vitest, tarefas, lgpd]

requires:
  - phase: 34-01
    provides: item de tarefa sem data na Agenda (a tela do 34-04 chamará atualizarDataTarefa)
provides:
  - "lib/validations/tarefa.ts: tarefaUuidSchema, ehDataIsoValida, dataConclusaoTarefaSchema, adicionarTarefaSchema, atualizarDataTarefaSchema (schemas puros)"
  - "adicionarTarefa e atualizarDataTarefa validam formato ANTES do banco, com o mesmo TarefaResult"
affects: [34-03, 34-04, 34-05, 34-06]

tech-stack:
  added: []
  patterns:
    - "Schemas das Server Actions de tarefa em módulo puro (arquivo 'use server' só exporta funções async)"
    - "Recusa de formato devolve código fixo 'generic', sem mensagem do zod e sem eco do valor"

key-files:
  created:
    - lib/validations/tarefa.ts
    - tests/agenda2/tarefas-validacao.test.ts
  modified:
    - app/actions/tarefas.ts
    - tests/agenda2/tarefas-revalida-agenda.test.ts

key-decisions:
  - "Zod só confere formato (uuid e AAAA-MM-DD de calendário); quem pode mexer em qual tarefa continua só na RLS"
  - "ehDataIsoValida é cópia deliberada de ehDataValida da Agenda 2 (módulo irmão), para não editar lib/validations/agenda2.ts"
  - "Em adicionarTarefa, data vazia/null/ausente continua significando 'sem data' (dataConclusao || null antes do schema)"

patterns-established:
  - "safeParse como primeira linha da Server Action, antes de createClient()"

requirements-completed: [D-01, D-05]

coverage:
  - id: D1
    description: "adicionarTarefa e atualizarDataTarefa recusam id fora de uuid e data fora de AAAA-MM-DD válido antes de qualquer ida ao banco, com retorno fixo generic"
    requirement: "D-01, D-05"
    verification:
      - kind: unit
        ref: "tests/agenda2/tarefas-validacao.test.ts#recusa-adicionar / recusa-atualizar"
        status: pass
    human_judgment: false
  - id: D2
    description: "Nenhuma resposta de recusa repete o valor enviado (LGPD)"
    requirement: "D-01, D-05"
    verification:
      - kind: unit
        ref: "tests/agenda2/tarefas-validacao.test.ts#sem-eco"
        status: pass
    human_judgment: false
  - id: D3
    description: "A ficha continua funcionando: AAAA-MM-DD ou null aceitos; data vazia/null/ausente grava sem data"
    requirement: "D-01, D-05"
    verification:
      - kind: unit
        ref: "tests/agenda2/tarefas-validacao.test.ts#aceita-adicionar / aceita-atualizar"
        status: pass
      - kind: unit
        ref: "tests/agenda2/tarefas-revalida-agenda.test.ts#as outras escritas da ficha também revalidam /agenda-2"
        status: pass
    human_judgment: false
  - id: D4
    description: "Autorização continua só na RLS: com 0 linhas do banco, atualizarDataTarefa devolve nao_encontrada"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "tests/agenda2/tarefas-validacao.test.ts#rls-continua"
        status: pass
    human_judgment: false

duration: 6min
completed: 2026-12-16
status: complete
---

# Phase 34 Plan 02: Validação de formato das ações de tarefa Summary

**As duas Server Actions de tarefa que a fase passa a chamar de lugares novos (`atualizarDataTarefa` e `adicionarTarefa`) agora conferem uuid e data AAAA-MM-DD com zod antes de tocar no banco, recusando com `generic` fixo e sem repetir o que foi enviado, mantendo o contrato `TarefaResult` e a RLS como única autorização.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-16T21:00:00Z
- **Completed:** 2026-12-16T21:06:00Z
- **Tasks:** 2
- **Files modified:** 4 (2 de produção, 2 de teste)

## Accomplishments

- Em linguagem simples: essas duas funções podem ser chamadas pela internet por qualquer pessoa logada. Antes aceitavam qualquer coisa e deixavam o banco reclamar; agora conferem primeiro se o identificador e a data têm o formato certo e, se não tiverem, recusam com uma resposta genérica que não repete o que veio. Quem pode mexer em qual tarefa continua decidido pelas regras do banco.
- `lib/validations/tarefa.ts` (novo, puro, sem `next/*` nem cliente Supabase): `tarefaUuidSchema = z.uuid()`, `ehDataIsoValida` (formato, `parseISO` válido, formatar de volta igual), `dataConclusaoTarefaSchema` (mensagem fixa), `adicionarTarefaSchema` e `atualizarDataTarefaSchema` (data anulável).
- `app/actions/tarefas.ts`: `safeParse` como primeira linha das duas ações, antes de `createClient()`; a gravação usa `parsed.data` com as mesmas chaves de hoje (`cliente_id`, `tipo_tarefa_id`, `data_conclusao`; `data_conclusao` + `eq("id")`).
- `toggleTarefa`, `removerTarefa`, `getTarefasAction`, `getTiposTarefa` e os tipos `TarefaErrorCode`/`TarefaResult` não foram tocados (nenhuma linha dessas aparece no diff).

## Task Commits

1. **Tarefa 1: schemas zod (lib/validations/tarefa.ts)**
   - RED `c7ab06d` — `test(34-02): add failing tests for schemas das acoes de tarefa` (módulo inexistente)
   - GREEN `44b2497` — `feat(34-02): schemas zod puros das acoes de tarefa`
2. **Tarefa 2: ações validam antes do banco**
   - RED `85686de` — `test(34-02): add failing tests for acoes de tarefa validando antes do banco` (6 casos vermelhos: 5 recusas + sem-eco)
   - GREEN `adcd556` — `feat(34-02): adicionarTarefa e atualizarDataTarefa validam formato antes do banco`

**Plan metadata:** commit `docs(34-02)` separado, feito depois deste arquivo.

## Files Created/Modified

- `lib/validations/tarefa.ts` — schemas puros das duas ações (cabeçalho explica: só formato, RLS é a autorização, sem eco do valor).
- `app/actions/tarefas.ts` — validação nas duas ações e comentários atualizados.
- `tests/agenda2/tarefas-validacao.test.ts` — 36 casos: schemas, recusa sem tocar no banco (`createClient`/`from`/`revalidatePath` não chamados), sem-eco, aceita o que a ficha envia, rls-continua.
- `tests/agenda2/tarefas-revalida-agenda.test.ts` — troca de ids (ver abaixo).

## Mudança de propósito em teste antigo

Em `tests/agenda2/tarefas-revalida-agenda.test.ts`, SÓ nos casos `adicionarTarefa` e `atualizarDataTarefa`, os ids `"c1"`, `"tipo1"` e `"t1"` foram trocados por constantes uuid v4 inventadas (`UUID_CLIENTE`, `UUID_TIPO`, `UUID_TAREFA`), porque o teste antigo usava ids que a validação nova recusa. Os casos de `toggleTarefa` e `removerTarefa` ficaram com `"t1"`. As asserções (revalida `/clientes` e `/agenda-2`) não mudaram.

## Confirmações

- **`TarefaResult` não mudou**: `TarefaErrorCode = "nao_encontrada" | "generic"` e `TarefaResult` intactos (checagem automática do verify e `git diff` sem nenhuma linha dos símbolos protegidos).
- **LGPD**: nenhuma mensagem do zod sai das ações; retorno fixo `{ error: { code: "generic" } }`; `app/actions/tarefas.ts` não contém `.error.issues`, `console.` nem `.message`; nenhum dado novo coletado ou gravado.
- **Escopo**: `git diff --stat ee56da5 -- components/clientes/ClienteDetailSheet.tsx lib/validations/agenda2.ts` vazio. Sem dependência nova, sem migration, nada em `supabase/`, `app/actions/funil.ts` intacto, `.planning/config.json` não tocado.
- **Compatibilidade com a ficha**: a ficha envia `"yyyy-MM-dd"` ou `null` (`atualizarDataTarefa`) e `"yyyy-MM-dd"` ou `null` (`adicionarTarefa`); ambos cobertos pelos casos `aceita-*`.

## Resultados de verificação

- `npx vitest run tests/agenda2/tarefas-validacao.test.ts tests/agenda2/tarefas-revalida-agenda.test.ts`: **2 arquivos, 43 testes, todos passando**.
- `npx tsc --noEmit`: limpo. `npx eslint --max-warnings 0` nos 4 arquivos tocados: limpo.
- Checagens de fonte dos dois verify (`OK schema puro`, `OK acoes validadas`): passaram.
- Nenhum teste de RLS/banco real foi executado (regra do dono).

## Decisions Made

Ver `key-decisions` no cabeçalho.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## Known Stubs

None.

## Threat Flags

None — nenhuma superfície nova além da prevista no `<threat_model>` (T-34-05..T-34-08 mitigadas).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- As telas novas (34-03 sugestão ao mover o cartão e 34-04 "Definir data" na Agenda) podem chamar `adicionarTarefa`/`atualizarDataTarefa` com a entrada já validada; devem mandar uuid e `"yyyy-MM-dd"` ou `null`.
- Não foi feito push (deploy é do orquestrador: staging antes de master).

## Self-Check: PASSED

- Arquivos: `lib/validations/tarefa.ts`, `app/actions/tarefas.ts`, `tests/agenda2/tarefas-validacao.test.ts`, `tests/agenda2/tarefas-revalida-agenda.test.ts` — existem.
- Commits: `c7ab06d`, `44b2497`, `85686de`, `adcd556` — presentes no `git log`.

---
*Phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente*
*Completed: 2026-12-16*
