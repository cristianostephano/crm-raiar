---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
plan: 05
subsystem: funil
tags: [nextjs, react, vitest, kanban, tarefas, sugestao, lgpd]

requires:
  - phase: 34-02
    provides: adicionarTarefa validada (uuid + AAAA-MM-DD) antes do banco
  - phase: 34-03
    provides: deveSugerirTarefa (sem papel, etapa final fora) e SugerirTarefaDialog
provides:
  - "components/clientes/KanbanBoard.tsx: estado sugestao, função abrirSugestaoSeCabivel chamada nos dois pontos de movimento (arrastar e setas) e SugerirTarefaDialog montado"
  - "tests/clientes/kanban-sugestao-tarefa.test.tsx: integração das setas + guarda estática dos dois pontos de movimento"
affects: [34-06]

tech-stack:
  added: []
  patterns:
    - "Uma única função (abrirSugestaoSeCabivel) para os dois caminhos de movimento, chamada só depois do movimento confirmado"
    - "Arrastar do dnd-kit provado por regra pura + guarda de texto (não simulável de forma determinística no jsdom)"

key-files:
  created:
    - tests/clientes/kanban-sugestao-tarefa.test.tsx
  modified:
    - components/clientes/KanbanBoard.tsx
    - tests/clientes/kanban-card-filtrado.test.tsx

key-decisions:
  - "D-07 (dono): abrirSugestaoSeCabivel chama deveSugerirTarefa só com origem e destino; vendedor e Supervisor recebem igual"
  - "D-08 (dono): entrar em '1ª venda concluída' não abre a janela, para nenhum papel (decidido dentro da regra)"
  - "A sugestão nunca mexe em grouped nem chama moverCard; moverCard continua com exatamente 2 chamadas e app/actions/funil.ts fica sem diff"

patterns-established:
  - "Nome do cliente da sugestão vem do cartão já em memória (nenhuma leitura nova, nada em URL ou log)"

requirements-completed: [D-05, D-07, D-08]

coverage:
  - id: K1
    description: "Setas Avançar/Voltar: movimento OK abre 'Quer marcar uma tarefa com data?' com o nome do cliente, para vendedor e Supervisor; nada é criado sem clique"
    requirement: "D-05, D-07"
    verification:
      - kind: unit
        ref: "tests/clientes/kanban-sugestao-tarefa.test.tsx"
        status: pass
    human_judgment: false
  - id: K2
    description: "Movimento com erro não abre a janela; entrar em '1ª venda concluída' não abre (vendedor e Supervisor)"
    requirement: "D-05, D-08"
    verification:
      - kind: unit
        ref: "tests/clientes/kanban-sugestao-tarefa.test.tsx"
        status: pass
    human_judgment: false
  - id: K3
    description: "'Agora não' não grava, não repete o movimento e o cartão continua na tela; 'Marcar tarefa' grava uma vez com AAAA-MM-DD e mostra o toast"
    requirement: "D-05"
    verification:
      - kind: unit
        ref: "tests/clientes/kanban-sugestao-tarefa.test.tsx"
        status: pass
    human_judgment: false
  - id: K4
    description: "Arrastar usa a mesma função depois do erro e do toast, com sourceEtapa/targetEtapa; moverCard com 2 chamadas; a função da sugestão não toca em setGrouped/moverCard"
    requirement: "D-05"
    verification:
      - kind: unit
        ref: "tests/clientes/kanban-sugestao-tarefa.test.tsx (guarda estática) + tests/clientes/sugestao-tarefa-regra.test.ts"
        status: pass
    human_judgment: false

duration: 10min
completed: 2026-12-16
status: complete
---

# Phase 34 Plan 05: Sugestão de tarefa ao mover o cartão no Kanban Summary

**Kanban abre "Quer marcar uma tarefa com data?" depois de um movimento confirmado (setas e arrastar), para vendedor e Supervisor, nunca ao entrar em "1ª venda concluída", sem criar nada sem clique e sem tocar em moverCard/mover_card_funil.**

## Performance

- **Duration:** ~10 min
- **Tasks:** 2
- **Files modified:** 3 (1 de produção, 2 de teste)

## Accomplishments

- Em linguagem simples: depois que o cartão muda de coluna com sucesso, aparece uma janelinha perguntando se a pessoa quer marcar uma tarefa com data. Se ela fechar ("Agora não" ou Esc), o cartão continua onde está e nada é criado. Se escolher tipo e data e clicar em "Marcar tarefa", a tarefa vai para a ficha e para a Agenda do vendedor responsável, e aparece o aviso "Tarefa marcada. Ela aparece na Agenda."
- `abrirSugestaoSeCabivel(moving, origem, destino, etapaLabel)` é a única função que decide abrir a janela: consulta `deveSugerirTarefa({ origem, destino })` (sem papel, D-07) e guarda só id, nome e etapa do cartão já carregado.
- Fiação nos dois pontos: `handleMoverEtapaAdjacente` (setas) e `handleDragEnd` (arrastar), sempre depois do `if (result.error) {...return}` e do toast de sucesso.
- `SugerirTarefaDialog` montado ao lado de `ClienteDetailSheet`, com `onCriada` mostrando o toast de confirmação.

## Task Commits

1. **Tarefa 1 (RED): testes de integração das setas** - `dc3b6d1` (test)
2. **Tarefa 1 (GREEN): estado, função única, setas e janela montada** - `34d8704` (feat)
3. **Tarefa 2 (RED): guarda estática dos dois pontos de movimento** - `4ab3eb0` (test)
4. **Tarefa 2 (GREEN): arrastar chama a mesma função + comentário do componente** - `e99dbfc` (feat)

## Files Created/Modified

- `components/clientes/KanbanBoard.tsx` - estado `sugestao`, `abrirSugestaoSeCabivel`, duas chamadas, `<SugerirTarefaDialog>` montado, comentário da Fase 34.
- `tests/clientes/kanban-sugestao-tarefa.test.tsx` - novo: 8 casos de integração das setas (abre ao avançar/voltar, erro não abre, Supervisor abre, etapa final não abre para os dois papéis, "Agora não", "Marcar tarefa") + 4 casos de guarda estática.
- `tests/clientes/kanban-card-filtrado.test.tsx` - mudança só de dublê: acrescentado `vi.mock("@/app/actions/tarefas", ...)`, porque o Kanban agora importa a janela, que importa essas ações. O diff contra `ee56da5` tem só essas linhas.

## Por que o arrastar é provado por regra pura + guarda de texto

O arrastar do dnd-kit depende de eventos de ponteiro/medidas de layout que o jsdom não simula de forma determinística (o próprio `kanban-card-filtrado.test.tsx` já evita). Por isso o caminho de arrastar é provado de duas formas: a regra pura (`tests/clientes/sugestao-tarefa-regra.test.ts`, do 34-03) cobre "mesma coluna não sugere" e "etapa final não sugere"; e a guarda estática lê o texto do `KanbanBoard.tsx` e confirma que existem exatamente 2 `await moverCard(` e 3 `abrirSugestaoSeCabivel(`, que a chamada do arrastar vem depois de `if (result.error)` e de `showToast("success"` e recebe `sourceEtapa, targetEtapa`, e que a função da sugestão não contém `setGrouped` nem `moverCard`. O caminho das setas usa a integração real no jsdom.

## Decisions Made

- D-07 (dono): o Supervisor também recebe a sugestão; a função não consulta o papel (a prop `callerRole` segue existindo para os outros usos dela).
- D-08 (dono): mover para "1ª venda concluída" não abre a janela, para nenhum papel (teste com vendedor e Supervisor).
- Nada em `app/actions/funil.ts`, `supabase/`, `ClienteCard`, `ClienteDetailSheet` ou `lib/funil/etapas.ts` mudou (diff vazio contra `ee56da5`).

## Deviations from Plan

None - plano executado exatamente como escrito.

## Issues Encountered

None. Observação de ambiente: `python` não existe nesta máquina; a edição do arquivo de teste foi feita com a ferramenta de edição de arquivos.

## Verificação

- `npx vitest run tests/clientes/kanban-sugestao-tarefa.test.tsx tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/sugerir-tarefa-dialog.test.tsx tests/clientes/cliente-card-setas-etapa.test.tsx` - 5 arquivos, 44 testes, todos verdes.
- `npx tsc --noEmit` - sem erros.
- `npx eslint --max-warnings 0` nos três arquivos tocados - sem avisos.
- Checagem de texto: exatamente 2 `await moverCard(`, 3 `abrirSugestaoSeCabivel(` e nenhum `console.` no Kanban.
- RED confirmado antes de cada GREEN (5 falhas na Tarefa 1; 2 falhas na Tarefa 2). Nenhum teste de RLS ou de banco real foi executado.

## LGPD / Privacidade por padrão

- O nome do cliente vem do cartão já carregado na tela; nenhuma leitura nova, nada em URL, nada em log (`console.` ausente).
- Nenhum campo novo, nenhuma coleta nova; a janela não tem texto livre; mensagens de erro são fixas.
- Autorização continua na RLS; a sugestão não cria nada sem o clique em "Marcar tarefa". Risco aceito T-34-21 (Supervisor criar tarefa pela sugestão) é decisão do dono (D-07).

## Nota para o checkpoint 34-06

O tipo "Reunião" não existe nos tipos iniciais — o dono precisa criá-lo em Configurações ANTES de conferir o Preview (sem migration, D-04; passo OQ-1 do checkpoint 34-06).

## Known Stubs

Nenhum.

## Threat Flags

Nenhum: não há nova superfície de rede, autenticação ou esquema; a ação `adicionarTarefa` já existia e é chamada só após o clique.

## Self-Check: PASSED

- Arquivos: `components/clientes/KanbanBoard.tsx`, `tests/clientes/kanban-sugestao-tarefa.test.tsx`, `tests/clientes/kanban-card-filtrado.test.tsx` existem.
- Commits `dc3b6d1`, `34d8704`, `4ab3eb0`, `e99dbfc` existem no git log.
