---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
plan: 01
subsystem: agenda
tags: [nextjs, supabase, postgrest, rls, vitest, agenda2, tarefas]

requires:
  - phase: quick 261103-j1v
    provides: leitura das tarefas COM data da ficha na Agenda (em produção desde 2026-12-14)
provides:
  - "Item de tarefa sem data (Agenda2TarefaInfo.semData) tratado como hoje e nunca atrasado"
  - "ROTULO_SEM_DATA = 'Sem data — defina uma' para a tela (plano 34-04)"
  - "Leitura privada lerTarefasSemData na Lista e no calendário (quando o período contém hoje)"
  - "Selo do menu com or único: abertas sem data + abertas com data entre 90 dias e hoje"
  - "Clientes perdidos e encerrados fora das 4 consultas por uma constante privada (D-06)"
  - "Prova estática de que as regras de acesso de tarefas/clientes continuam as da 0002"
affects: [34-04, 34-06]

tech-stack:
  added: []
  patterns:
    - "Constante privada única de status excluído, usada como o mesmo not-in em todas as consultas"
    - "Dublê de Supabase que registra as chamadas por consulta (cada select abre uma consulta)"
    - "Prova de isolamento por predicado sobre os arquivos de migration, sem número fixo"

key-files:
  created: []
  modified:
    - lib/agenda2/itens.ts
    - lib/supabase/queries/agenda2Tarefas.ts
    - tests/agenda2/itens-tarefas.test.ts
    - tests/agenda2/agenda2-tarefas-query.test.ts
    - tests/agenda2/tarefas-agenda-esquema.test.ts

key-decisions:
  - "D-06 (dono): encerrado + perdido saem de TODAS as leituras da Agenda e do selo por UMA constante privada; 'ganho' e 'em_andamento' continuam"
  - "Item sem data entra depois das tarefas com data do mesmo dia (mesclarAgenda2PorData(comData, semData))"
  - "Calendário só lê as sem data quando o período visível contém hoje (comparação de texto AAAA-MM-DD)"
  - "Filtro de dono do selo é de APRESENTAÇÃO; a fronteira de permissão continua sendo a RLS"

patterns-established:
  - "Funções de leitura novas ficam privadas para não quebrar os dublês vi.mock que listam só as 4 exportações"

requirements-completed: [D-01, D-02, D-06, D-BADGE]

coverage:
  - id: D1
    description: "Tarefa aberta sem data chega à Lista como item de hoje (semData), nunca atrasada e sem disparar 'visita parecida'"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "tests/agenda2/itens-tarefas.test.ts#item sem data (Fase 34, D-01)"
        status: pass
      - kind: unit
        ref: "tests/agenda2/agenda2-tarefas-query.test.ts#mapeamento-sem-data"
        status: pass
    human_judgment: false
  - id: D2
    description: "Calendário inclui as sem data só quando o período contém hoje; falha da leitura sem data rejeita"
    requirement: "D-01"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-tarefas-query.test.ts#periodo-com-hoje / periodo-sem-hoje / periodo-sem-data-erro"
        status: pass
    human_judgment: false
  - id: D3
    description: "Limite de 90 dias da leitura com data da Lista mantido; leitura sem data sem limite de dias"
    requirement: "D-02"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-tarefas-query.test.ts#corte folgado / lista-sem-data-filtros"
        status: pass
    human_judgment: false
  - id: D4
    description: "Clientes perdidos e encerrados fora das quatro consultas (Lista com data, sem data, calendário, selo)"
    requirement: "D-06"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-tarefas-query.test.ts#paridade do filtro de status (D-06)"
        status: pass
    human_judgment: false
  - id: D5
    description: "Selo soma as sem data numa única consulta e só estreita o que a RLS deixa ver"
    requirement: "D-BADGE"
    verification:
      - kind: unit
        ref: "tests/agenda2/agenda2-tarefas-query.test.ts#selo / selo-so-estreita"
        status: pass
      - kind: unit
        ref: "tests/agenda2/app-layout-contagem.test.tsx#tarefas-falham"
        status: pass
    human_judgment: false
  - id: D6
    description: "As sintaxes or=(data_conclusao.is.null,and(...)) e not.in em recurso embutido funcionam no PostgREST real"
    verification: []
    human_judgment: true
    rationale: "Só se prova contra o PostgREST real; o roteiro do Preview da staging está no plano 34-06"

duration: 12min
completed: 2026-12-16
status: complete
---

# Phase 34 Plan 01: Leitura das tarefas sem data na Agenda e selo do menu Summary

**A Agenda agora lê as tarefas abertas sem data da ficha como itens de hoje (nunca atrasados), o selo do menu as conta numa única consulta, e clientes perdidos/encerrados saem de todas as leituras por uma constante única.**

## Performance

- **Duration:** 12 min
- **Started:** 2026-12-16T20:47:00Z
- **Completed:** 2026-12-16T20:59:00Z
- **Tasks:** 3
- **Files modified:** 5 (2 de produção, 3 de teste)

## Accomplishments

- Em linguagem simples: antes, a Agenda só mostrava tarefa que tinha data. Agora a tarefa aberta sem data também chega, como se fosse de hoje, sem contar como atrasada, e o número ao lado de "Agenda" no menu passa a contá-la. Tarefas de clientes Perdidos (decisão do dono) deixam de aparecer na Agenda e no número, mas continuam na ficha do cliente.
- `lib/agenda2/itens.ts`: campo `semData`, constante `ROTULO_SEM_DATA` e as três exceções (seção Hoje mesmo depois da meia-noite, nunca atrasado, ignorado no aviso de "visita parecida"). `bucketDoItem` e `LIMITE_DIAS_TAREFAS_ATRASADAS = 90` ficaram intactos.
- `lib/supabase/queries/agenda2Tarefas.ts`: leitura privada `lerTarefasSemData`, `mapRow` com o "hoje" de São Paulo, Lista e calendário mesclando as duas leituras, selo com `or` único e a exclusão de status centralizada.
- Prova estática de isolamento: as 4 regras de acesso de `tarefas` e a regra de leitura de `clientes` continuam só na 0002, sem ninguém derrubando ou somando outra; `data_conclusao` anulável; `'perdido'` existe no enum.

## Task Commits

1. **Tarefa 1: modelo puro do item sem data**
   - RED `ce9d4bb` — `test(34-01): add failing tests for item sem data (semData)` (4 casos vermelhos)
   - GREEN `67d20a7` — `feat(34-01): item de tarefa sem data e sempre hoje, nunca atrasado`
2. **Tarefa 2: leitura sem data, selo com or único, perdidos fora (D-06)**
   - RED `69efd72` — `test(34-01): add failing tests for sem data read, selo or unico and D-06 status parity` (15 casos vermelhos)
   - GREEN `f66064d` — `feat(34-01): ler tarefas sem data na Agenda, selo com or unico e perdidos fora (D-06)`
3. **Tarefa 3: prova estática de isolamento** — `79a628d` — `test(34-01): prova estatica de isolamento das tarefas e clientes (RLS da 0002 intacta)` (sem fase RED: os casos descrevem o estado atual e passam desde o início, como o plano pede para uma tarefa não-TDD)

**Plan metadata:** commit `docs(34-01)` separado, feito depois deste arquivo.

## Files Created/Modified

- `lib/agenda2/itens.ts` — `semData?: true`, `ROTULO_SEM_DATA`, exceções em `agruparAgenda2`, `estaAtrasadoAgenda2`, `existeItemParecido` e comentário de cabeçalho da Fase 34.
- `lib/supabase/queries/agenda2Tarefas.ts` — `lerTarefasComDataDaLista` e `lerTarefasSemData` (privadas), `STATUS_CLIENTE_FORA_DA_AGENDA` e `FILTRO_STATUS_FORA_DA_AGENDA` (privadas), `mapRow(row, hoje)`, `getTarefasClienteAgenda2Periodo(inicio, fim, now?)`, selo com `.or`.
- `tests/agenda2/itens-tarefas.test.ts` — bloco "item sem data (Fase 34, D-01)" com 7 casos.
- `tests/agenda2/agenda2-tarefas-query.test.ts` — dublê que registra por consulta (método `is`, `rangeSemDataSpy`, `consultas`, `chamadasSemData`) e os casos novos.
- `tests/agenda2/tarefas-agenda-esquema.test.ts` — 6 casos de isolamento estático.

## Mudanças de propósito em asserções antigas (tests/agenda2/agenda2-tarefas-query.test.ts)

1. O caso "leitura: from('tarefas') uma vez" virou **duas vezes** (`lista-duas-leituras`): a Lista agora faz a leitura com data e a sem data, e todo `select` continua exatamente `SELECT_TAREFAS_AGENDA2`.
2. No selo, as asserções `not data_conclusao is null` / `gte` / `lte` deram lugar a **um `or` único** (`data_conclusao.is.null,and(data_conclusao.gte.2026-08-05,data_conclusao.lte.2026-11-03)`), com `gte` e `lte` vazios.
3. Por decisão do dono (D-06), a exclusão de status por igualdade negada (`neq ... "encerrado"`) virou **`not ... in "(encerrado,perdido)"`** nas três consultas antigas (Lista com data, calendário e selo); `neq` agora é sempre vazio. O título "cliente não encerrado" virou "cliente não encerrado nem perdido". Precedente: item (f) da quick j1v.

Os demais casos antigos (mapeamento com `toEqual` exato, ordem, paginação, corte de 90 dias, texto exato do select) passam sem edição de valor esperado. Os casos do calendário passaram a receber `now` explícito (determinismo; antes dependiam do relógio real, sem mudar o que afirmam).

## Confirmações

- **Exportações do módulo de leitura**: continuam exatamente `SELECT_TAREFAS_AGENDA2`, `getTarefasClienteAgenda2`, `getTarefasClienteAgenda2Periodo`, `getTarefasClientePendentesCount` (checagem automática do verify). `lerTarefasSemData`, `lerTarefasComDataDaLista`, `STATUS_CLIENTE_FORA_DA_AGENDA` e `FILTRO_STATUS_FORA_DA_AGENDA` **não são exportadas**, então os dublês `vi.mock` de `agenda2-actions.test.ts` e `app-layout-contagem.test.tsx` seguem válidos sem edição.
- **D-06**: lista `["encerrado", "perdido"]` (valores do enum real, 0002 + 0035), exatamente 4 ocorrências de `.not("clientes.status_acompanhamento", "in", FILTRO_STATUS_FORA_DA_AGENDA)` e nenhuma exclusão de status por igualdade negada.
- **LGPD / minimização**: nenhuma coluna nova no select (o teste do texto exato segue verde), nada de CNPJ/telefone/e-mail/contato, sem `console.*`, sem `.rpc(`, sem escrita, sem cliente administrativo nem chave de serviço, mensagens de erro fixas sem eco de dado do usuário, nada copiado para outra tabela.
- **Selo é APRESENTAÇÃO, não permissão**: o filtro `clientes.responsavel = usuário da sessão` só decide qual número aparece no menu (os PRÓPRIOS clientes, também para o Supervisor). A fronteira é a RLS. Dono e status ficam fora do `or` (AND de topo) e a contagem usa só o cliente da sessão, então o selo só estreita o que a RLS deixa ver (caso `selo-so-estreita`). Em erro, `getTarefasClientePendentesCount` rejeita e o layout (sem edição) transforma em 0 via `Promise.allSettled` — o caso existente "tarefas-falham" de `tests/agenda2/app-layout-contagem.test.tsx` continua verde sem edição.
- **Critério de conferência por papel (para o 34-06)**: VENDEDOR — o selo é IGUAL aos itens pendentes das seções Hoje + Atrasado da Agenda dele (mesmos filtros de 90 dias/hoje/sem data/D-06; visitas manuais pendentes entram nas duas contas). SUPERVISOR — o selo conta só os clientes DELE (responsável = ele), enquanto a Agenda dele mostra o time inteiro (RLS): selo menor que a Agenda, inclusive 0, é a divergência ESPERADA, não defeito.
- **Escopo**: `git diff --stat ee56da5 -- supabase/ lib/agenda/itens.ts app/actions/agenda2.ts "app/(app)/layout.tsx" tests/agenda2/agenda2-actions.test.ts tests/agenda2/app-layout-contagem.test.tsx` vazio. Nenhuma dependência nova, nenhuma migration, `app/actions/funil.ts` e a Agenda antiga intactos, `.planning/config.json` não tocado.

## Medição das regras de acesso (Tarefa 3)

| Medição | Data | Migrations | Último arquivo | Regras em `tarefas` | Regras de leitura em `clientes` | Onde |
|---------|------|-----------|----------------|--------------------|---------------------------------|------|
| Do plano | 2026-12-15 | 54 (0001 a 0054) | 0054_dashboard_filtro_vendedor.sql | 4: `acesso a tarefas gated pelo cliente pai (select\|insert\|update\|delete)` | 1: `vendedor ve os proprios clientes, supervisor ve todos` | todas na 0002 |
| Refeita na execução | 2026-12-16 | 54 | 0054_dashboard_filtro_vendedor.sql | 4 (mesmos nomes) | 1 (mesmo nome) | todas na 0002 |

Resultado: **iguais**. Nenhum achado de segurança. A busca foi sem comentários e em minúsculas, só leitura dos arquivos `.sql`. O teste afirma o predicado (toda regra encontrada está na 0002 com nome conhecido, conjunto não vazio), não um número fixo.

## Resultados de verificação

- `npx vitest run` nos 7 arquivos do plano (itens-tarefas, itens, limites-sincronizados, agenda2-tarefas-query, agenda2-actions, app-layout-contagem, tarefas-agenda-esquema): **7 arquivos, 152 testes, todos passando**.
- `npx tsc --noEmit`: limpo. `npx eslint --max-warnings 0` nos 5 arquivos tocados: limpo.
- Checagem de fonte do verify da Tarefa 2 (exportações, proibições, 4 filtros iguais): `OK leitura, selo e D-06`.
- Nenhum teste de RLS/banco real foi executado (regra do dono).

## Decisions Made

- Item sem data entra **depois** das tarefas com data do mesmo dia (1º argumento da mescla = leitura com data).
- A leitura sem data não tem limite de dias nem filtro de dono (não há data para envelhecer; a RLS escopa).
- Ver `key-decisions` no cabeçalho.

## Deviations from Plan

None - plan executed exactly as written. (O plano pedia fase RED só para as Tarefas 1 e 2; a Tarefa 3 é `type="auto"` sem `tdd`, por isso um único commit `test(34-01)` já verde.)

## Issues Encountered

None.

## Risco residual

As sintaxes `or=(data_conclusao.is.null,and(data_conclusao.gte.X,data_conclusao.lte.Y))` (selo) e `clientes.status_acompanhamento=not.in.(encerrado,perdido)` em recurso embutido (!inner) são aceitas pelos dublês e pela prova estática, mas só se provam de verdade contra o PostgREST real: **verificar no Preview da staging** (roteiro do plano 34-06). Se o PostgREST recusar, a Lista mostra o aviso fixo "Tarefas do cliente não carregaram." e o selo cai para 0 (rejeição tolerada pelo layout) — não derruba o menu nem a página.

## Known Stubs

None.

## Threat Flags

None — nenhuma superfície nova além da já prevista no `<threat_model>` do plano (T-34-01..T-34-28).

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- O item sem data já chega com `tarefa.semData = true` e `ROTULO_SEM_DATA` exportado: o plano 34-04 pode mostrar a etiqueta e o botão "Definir data".
- Não foi feito push (deploy é do orquestrador: staging antes de master).

## Self-Check: PASSED

- Arquivos: `lib/agenda2/itens.ts`, `lib/supabase/queries/agenda2Tarefas.ts`, `tests/agenda2/itens-tarefas.test.ts`, `tests/agenda2/agenda2-tarefas-query.test.ts`, `tests/agenda2/tarefas-agenda-esquema.test.ts` — existem.
- Commits: `ce9d4bb`, `67d20a7`, `69efd72`, `f66064d`, `79a628d` — presentes no `git log`.

---
*Phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente*
*Completed: 2026-12-16*
