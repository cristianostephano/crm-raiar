---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
verified: 2026-12-17T14:10:00Z
status: human_needed
score: 10/10 decisoes verificadas no codigo (D-01..D-09, D-BADGE); 4 comportamentos reais ainda sem conferencia humana
behavior_unverified: 0
overrides_applied: 0
re_verification: null
human_verification:
  - test: "Entrar como VENDEDOR e olhar o numero (selo) do menu Agenda; abrir a Agenda e comparar com a quantidade de itens atrasados + de hoje (incluindo os 'Sem data')"
    expected: "O selo soma tarefas abertas sem data + com data ate hoje (limite 90 dias) so dos PROPRIOS clientes, sem clientes perdidos/encerrados"
    why_human: "A leitura do selo usa a sintaxe or=(data_conclusao.is.null,and(...)) + not.in em recurso embutido. O PostgREST real aceitou a sintaxe numa sonda anonima, mas a contagem real so existe com sessao de vendedor (RLS)."
  - test: "Como VENDEDOR, na Agenda (Lista), clicar 'Definir data' num item 'Sem data - defina uma', escolher um dia; repetir na visao Dia e no dialogo do dia do calendario"
    expected: "O item vai para o dia escolhido apos a recarga; em Semana e Mes a grade nao mostra o botao; para o Supervisor o botao nao aparece"
    why_human: "Escrita real sob RLS e fluxo visual nao foram exercitados no Preview (Supervisor so viu 0 botoes, como esperado)."
  - test: "No Kanban, mover um cartao real de etapa (arrastando e pelas setas), como vendedor e como Supervisor; depois mover para '1a venda concluida'"
    expected: "Abre 'Quer marcar uma tarefa com data?' nos dois casos; 'Agora nao' nao cria nada; 'Marcar tarefa' cria a tarefa e ela aparece na Agenda; ao entrar em '1a venda concluida' a janela NAO abre"
    why_human: "Testes de componente cobrem a logica com mocks; a janela com movimento real e a criacao sob RLS (inclusive Supervisor criando para cliente de vendedor) nao foram conferidas no sistema real."
  - test: "Conferir na Agenda real (como Supervisor e como vendedor) que tarefas de um cliente marcado como PERDIDO e de um ENCERRADO nao aparecem, mas as de cliente GANHO aparecem"
    expected: "Perdidos/encerrados ausentes da Lista, do calendario e do selo; ganhos presentes"
    why_human: "O filtro not.in sobre recurso embutido (clientes!inner) foi provado so por testes com mock e por aceitacao de sintaxe; a exclusao em dados reais nao foi observada."
---

# Phase 34: Integrar o funil com a Agenda do vendedor - Relatorio de Verificacao

**Objetivo da fase (ROADMAP):** Tarefas abertas de clientes em andamento e ganhos (exceto perdidos e encerrados) aparecem na Agenda do vendedor, com ou sem data (as sem data como item de hoje pedindo uma data); o selo do menu conta as mesmas; ao mover um cartao de etapa o sistema sugere, sem obrigar, marcar uma tarefa com data, exceto ao entrar em "1a venda concluida" (D-08). Sem migration, sem mexer em mover_card_funil; visitas automaticas de clientes ganhos continuam fora (D-03).

**Status:** human_needed (nenhuma falha de codigo encontrada; restam conferencias no sistema real)
**Re-verificacao:** Nao (verificacao inicial)

## Verdades observaveis (decisoes do dono)

| # | Decisao | Status | Evidencia no codigo |
|---|---------|--------|---------------------|
| D-01 | Tarefa aberta sem data = item de HOJE, etiqueta "Sem data - defina uma", nunca atrasada | VERIFICADO | `lerTarefasSemData` (`.is("data_conclusao", null).eq("concluida", false)`) em `lib/supabase/queries/agenda2Tarefas.ts`; `mapRow` projeta em hoje de Sao Paulo com `tarefa.semData`; `agruparAgenda2` forca bucket "hoje"; `estaAtrasadoAgenda2` e `mostraAtraso` do `Agenda2ItemRow` excluem `semData`; `ROTULO_SEM_DATA` renderizado como Badge no lugar da data. |
| D-02 | Limite de 90 dias mantido | VERIFICADO | `LIMITE_DIAS_TAREFAS_ATRASADAS = 90` em `lib/agenda2/itens.ts:74`; usado na Lista com data e no selo; teste `itens-tarefas.test.ts` afirma 90 (passou). |
| D-03 | Visitas de clientes ganhos seguem fora; Agenda antiga intocada | VERIFICADO | `git diff ee56da5..HEAD` sem nenhuma alteracao em `lib/agenda/`, `components/agenda/`, `lib/validations/agenda2.ts`, `app/(app)/layout.tsx`; nenhuma leitura de visitas automaticas adicionada (so tabela `tarefas`). |
| D-04 | Nenhum campo novo, nenhuma migration | VERIFICADO | `git diff --stat ee56da5..HEAD -- supabase` vazio; `git log ee56da5..HEAD -- supabase` vazio; dialogo usa tipo de tarefa existente. |
| D-05 | Mover cartao so SUGERE; nada automatico; `mover_card_funil`/`funil.ts` intocados; 2 pontos de chamada | VERIFICADO | `app/actions/funil.ts` sem diff; `grep "await moverCard("` = exatamente 2 (KanbanBoard linhas 580 e 646), cada um seguido de `abrirSugestaoSeCabivel` somente apos `result.error` tratado (rollback + return). `SugerirTarefaDialog` so chama `adicionarTarefa` em `handleMarcar` (clique em "Marcar tarefa", tipo e data obrigatorios); "Agora nao"/fechar so fecham. |
| D-06 | Perdidos E encerrados fora das 4 leituras e do selo | VERIFICADO | Constante unica `STATUS_CLIENTE_FORA_DA_AGENDA = ["encerrado","perdido"]` -> `FILTRO_STATUS_FORA_DA_AGENDA`, aplicada em `lerTarefasComDataDaLista`, `lerTarefasSemData`, `lerComData` do periodo e em `getTarefasClientePendentesCount`. Efeito em dados reais: ver human_verification 4. |
| D-07 | Sem parametro de papel; Supervisor recebe a sugestao | VERIFICADO | `deveSugerirTarefa(movimento, regras)` so recebe origem/destino e `naEtapaFinal`; `abrirSugestaoSeCabivel` nao consulta papel. |
| D-08 | Sem sugestao ao entrar na etapa final; constante false | VERIFICADO | `SUGERIR_TAREFA_NA_ETAPA_FINAL = false`; regra retorna false quando `destino === ETAPA_FINAL` e tambem quando origem === destino. |
| D-09 | "Definir data" na Lista, Dia e dialogo do dia; nao em Semana/Mes | VERIFICADO | `onDefinirData` so aparece em `Agenda2List` (Lista + calendario), `Agenda2Calendario` (repassa so a `Agenda2CalendarioDia` e ao dialogo do dia), `Agenda2CalendarioDia` e `Agenda2ItemRow`; nenhum componente de grade Semana/Mes o recebe. Botao so com `semData && podeAlterar` (`podeAlterar = !isSupervisor`). |
| D-BADGE | Selo conta as mesmas tarefas sem data | VERIFICADO | `getTarefasClientePendentesCount`: `.eq("concluida", false)` + `.or("data_conclusao.is.null, and(gte limite, lte hoje)")` + dono = usuario + status fora. Layout (inalterado) ja consome essa funcao. |

**Score:** 10/10 verificados por leitura de codigo e testes (7 arquivos de teste rodados por mim sem banco: 149 testes passaram).

## Autorizacao e Privacidade por Design

| Item | Status | Evidencia |
|------|--------|-----------|
| Autorizacao so na RLS | OK | Leituras sem filtro de dono nem checagem de papel (exceto filtro de apresentacao do selo, documentado e que so estreita); sem cliente admin, sem service role, sem RPC nova; `atualizarDataTarefa`/`adicionarTarefa` escrevem pela sessao do usuario, 0 linhas -> "nao_encontrada". |
| Validacao antes do banco | OK | `lib/validations/tarefa.ts` (uuid + data AAAA-MM-DD calendario valido, nullable); erro devolve codigo fixo "generic", mensagens do zod nunca ecoam o valor. |
| Sem novos dados pessoais | OK | `SELECT_TAREFAS_AGENDA2` so traz razao social/nome fantasia, responsavel, status, tipo, datas; nada copiado para outra tabela. |
| Sem `console.*` | OK | grep nos arquivos de producao tocados: nenhum. |
| Sem texto livre na sugestao | OK | `SugerirTarefaDialog` so tem tipo + data; mensagens de erro fixas. |
| Marcadores de divida (TODO/FIXME/TBD/XXX) | OK | Nenhum nos arquivos de producao da fase. |

## Anti-padroes

Nenhum bloqueador. Observacao (informativa): tarefa sem data concluida pela Agenda some na recarga e so se desfaz na ficha (D-09, decisao do dono, documentado).

## Resumo

Todas as decisoes D-01..D-09 e D-BADGE estao realmente implementadas e ligadas no codigo, nao so declaradas nos SUMMARYs. Nao ha lacunas que bloqueiem a fase. O status e `human_needed` apenas porque quatro comportamentos dependem de sessao real de vendedor/dados reais (selo, "Definir data", janela do Kanban com movimento real, exclusao de perdidos em dados reais), que o proprio 34-06-SUMMARY registra como nao verificados no sistema real. A fase ja esta publicada em staging e master.

_Verificado: 2026-12-17_
_Verificador: Claude (gsd-verifier)_
