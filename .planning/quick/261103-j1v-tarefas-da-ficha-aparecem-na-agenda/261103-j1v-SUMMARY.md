---
phase: quick-261103-j1v
plan: 01
subsystem: agenda2
tags: [agenda, tarefas, leitura-direta, supabase-rls, lgpd, tdd]
requires:
  - phase: quick-261009-npp
    provides: base da81624362df78875d628b8ef289cc9c5deea65f (Agenda 2 com calendário e filtro de vendedor)
provides:
  - "Tarefas com data das fichas dos clientes aparecem sozinhas na Agenda (Lista, Dia, Semana, Mês), com etiqueta 'Tarefa do cliente' + tipo"
  - "Concluir/Desmarcar de tarefa pela MESMA ação da caixinha da ficha (toggleTarefa)"
  - "Abrir ficha (Vendedor e Supervisor) e selo do menu somando visitas manuais + tarefas de hoje/atrasadas"
affects: [agenda2, menu-lateral, ficha-do-cliente]
tech-stack:
  added: []
  patterns:
    - "Leitura direta de tabela com embutidos PostgREST (clientes!inner, tipos_tarefa, profiles) sob RLS, sem RPC e sem migration"
    - "Mescla por data de duas listas já ordenadas (sem reordenar nenhuma fonte)"
    - "Falha parcial: Promise.allSettled + marca tarefasFalharam (aviso na tela, nunca lista parcial em silêncio)"
    - "Prova estática do esquema lendo só supabase/migrations/*.sql"
key-files:
  created:
    - lib/supabase/queries/agenda2Tarefas.ts
    - tests/agenda2/itens-tarefas.test.ts
    - tests/agenda2/agenda2-tarefas-query.test.ts
    - tests/agenda2/tarefas-agenda-esquema.test.ts
    - tests/agenda2/tarefas-revalida-agenda.test.ts
  modified:
    - lib/agenda2/itens.ts
    - app/actions/agenda2.ts
    - app/actions/tarefas.ts
    - app/(app)/layout.tsx
    - app/(app)/agenda-2/page.tsx
    - components/agenda2/Agenda2ItemRow.tsx
    - components/agenda2/Agenda2CalendarioDia.tsx
    - components/agenda2/Agenda2CalendarioSemana.tsx
    - components/agenda2/Agenda2CalendarioMes.tsx
    - components/agenda2/Agenda2Calendario.tsx
    - components/agenda2/Agenda2List.tsx
    - tests/agenda2/agenda2-actions.test.ts
    - tests/agenda2/app-layout-contagem.test.tsx
    - tests/agenda2/agenda2-item-row.test.tsx
    - tests/agenda2/agenda2-calendario-semana.test.tsx
    - tests/agenda2/agenda2-calendario-mes.test.tsx
    - tests/agenda2/agenda2-list.test.tsx
    - tests/agenda2/agenda2-calendario-integracao.test.tsx
key-decisions:
  - "Sem migration: leitura direta da tabela tarefas (agenda_do_vendedor() não serve — P-01)"
  - "Limite de 90 dias de atraso nas tarefas ABERTAS da Lista e do selo, em constante única LIMITE_DIAS_TAREFAS_ATRASADAS"
  - "Falha só das tarefas mantém as visitas manuais e mostra aviso com Tentar novamente"
requirements-completed: [QUICK-261103-j1v]
status: complete
completed: 2026-11-03
---

# Phase quick-261103-j1v Plan 01: Tarefas da ficha aparecem na Agenda Summary

**As tarefas com data das fichas dos clientes agora aparecem sozinhas na Agenda (Lista, Dia, Semana e Mês) com a etiqueta "Tarefa do cliente" + tipo; "Concluir" usa a mesma ação da caixinha da ficha; leitura direta sob RLS, sem nenhuma mudança no banco.**

## (a) Resposta do dono na Tarefa 1 (checkpoint)

O orquestrador apresentou ao dono, em linguagem simples, o texto completo do checkpoint: o que muda na tela, o limite de 90 dias nas tarefas atrasadas da Lista, a possível duplicidade com visitas anotadas à mão, o aviso quando as tarefas não carregam, "não há migration", o alerta de LGPD e que a staging usa dados reais. O dono respondeu **"vamos la"**, registrado como **APROVADO ("aprovo")**, **sem ajustes** (nenhum ajuste do caminho (a), nenhuma mudança de regra do caminho (b)). Nenhum código foi escrito antes dessa resposta; o commit do plano (`81bd7ba`) é só documentação.

Pontos de que o dono tomou ciência (acceptance da Tarefa 1): sem mudança no banco; Concluir = caixinha da ficha; Abrir ficha; sem Editar/Apagar para tarefas; número do menu = hoje + atrasadas (até 90 dias); limite de 90 dias e acúmulo de tarefas antigas do time aparecendo de uma vez; aviso quando as tarefas não carregam; Supervisor só olhando; possível duplicidade com visitas já anotadas à mão e aviso de "visita parecida" pelo nome exibido; pontos do alerta de LGPD.

## (b) Por que NÃO houve migration, e que nenhum código lê o banco real

`agenda_do_vendedor()` (0049) devolve só a razão social (sem Nome Fantasia), só tarefas abertas (a Agenda precisa das concluídas para riscar e para o calendário) e não tem recorte de período; mudar o retorno exigiria recriar a função e mexer no contrato da Agenda antiga. Por isso as tarefas são lidas direto da tabela `tarefas` pelo PostgREST, embutindo cliente, tipo e responsável, sob a RLS que já existe. **Nada mudou no banco; não há SQL para colar.** `supabase/` sem nenhum diff (provado pela guarda de escopo). Nenhum teste, script ou passo do gate leu o banco real (sem sonda, sem conta temporária, sem chave de serviço).

## (c) O que o Vendedor e o Supervisor veem agora

- **Lista, Dia, Semana e Mês:** toda tarefa ABERTA com data dos clientes que a pessoa pode ver (cliente não encerrado) aparece no dia certo, com o nome do cliente (Nome Fantasia, senão razão social), a etiqueta **"Tarefa do cliente"** e o tipo (ex.: "Visitar"). Na Semana e no Mês aparece um ícone de tarefa (com texto acessível "Tarefa do cliente").
- **Concluir** (Vendedor): faz o mesmo que marcar a caixinha na ficha (`toggleTarefa(tarefaId, true)`), sem janelinha; o histórico "Tarefa marcada como concluída" vem só do gatilho do banco, como hoje. **Desmarcar** na tarefa concluída chama `toggleTarefa(tarefaId, false)`.
- **Abrir ficha:** abre a ficha do cliente ali mesmo (Vendedor e Supervisor). Não existe Editar nem Apagar para tarefas (mudar data, apagar ou criar tarefa é na ficha). Fechar a ficha recarrega a Agenda.
- **Supervisor:** vê as tarefas do time com o nome do vendedor; só olha (sem Concluir) e pode Abrir ficha.
- **Número do menu:** visitas manuais pendentes do próprio usuário (como antes) + tarefas abertas dos PRÓPRIOS clientes que vencem hoje (fuso de São Paulo) ou estão atrasadas (até 90 dias). Cada contagem que falhar vale zero.

## (d) O que ficou igual

Visitas anotadas à mão (Adicionar, Editar, Apagar, Concluir com "O que foi feito", Desmarcar, repetir por semanas); a ficha do cliente; a Agenda antiga (continua escondida e sem nenhum diff: `components/agenda`, `lib/agenda`, `app/(app)/agenda`, `app/actions/agenda.ts`, `lib/supabase/queries/agenda.ts`). Tarefas SEM data e de clientes ENCERRADOS não aparecem.

## (e) Alerta de LGPD (conformidade)

- Nenhum dado novo é coletado nem guardado e nada é copiado: a Agenda só LÊ tarefas que já estão nas fichas (D-07).
- Colunas mínimas: nome do cliente (empresa), Nome Fantasia, responsável, status, tipo, data e conclusão da tarefa. **Não lê CNPJ, telefone, e-mail nem contato** (teste garante a ausência desses termos no select).
- Quem vê o quê não mudou: vendedor só os próprios clientes, supervisor o time — decidido só pela RLS de `clientes`/`tarefas` (sem policy nova, sem filtro de dono na leitura de lista). O selo do menu filtra explicitamente por dono para não virar o total do time no Supervisor.
- Sem exportação nova. A página passa a carregar categorias e produtos (listas de cadastro, não são dados pessoais) e, SÓ para o Supervisor, os nomes da equipe (id, nome, sobrenome — ele já os vê em Clientes e Ganhos). O Vendedor nunca recebe a lista da equipe. Falha nessas leituras vira lista vazia.
- A decisão final sobre o escopo à luz da LGPD é do dono, como responsável pelos dados (ele aprovou em chat).

## (f) Testes mudados DE PROPÓSITO

Só foram ACRESCENTADOS dublês e casos novos; **nenhuma asserção antiga foi alterada**: `agenda2-actions.test.ts` (dublê do módulo novo de leituras, padrão `[]`/0), `app-layout-contagem.test.tsx` (dublê da contagem nova, padrão 0), `agenda2-list.test.tsx` e `agenda2-calendario-integracao.test.tsx` (dublês de `toggleTarefa` e da ficha, mais os casos novos). `agenda2-item-row`, `agenda2-calendario-semana` e `agenda2-calendario-mes` só ganharam casos novos. Uma exceção de correção do PRÓPRIO teste novo: em `agenda2-calendario-semana.test.tsx` e na integração, duas asserções que eu mesmo escrevi nesta quick foram ajustadas antes do commit verde (seletor do chip da Semana por `[role="button"]`; "diálogo do dia fechou" por `queryByRole("dialog")`), pois miravam o elemento errado.

## (g) Resultado do gate (cada passo numa chamada separada)

| Passo | Resultado |
|-------|-----------|
| 1. Guarda de escopo (base `da81624362df78875d628b8ef289cc9c5deea65f`) | OK: só os 23 arquivos planejados mais `.planning/`; nada em `supabase/`; nada na Agenda antiga |
| 2. Testes afetados (24 arquivos) | **24 arquivos, 377 testes, todos verdes** (EXIT=0; levou 283 s com limite de 300 s, sem repetição por tempo-limite) |
| 3. `tsc --noEmit` | limpo (TSC_EXIT=0) |
| 4. `eslint --max-warnings 0` nos 23 arquivos | limpo (ESLINT_EXIT=0) |
| 5. `npm run build` | compilado e rota `/agenda-2` gerada; **BUILD_EXIT=0** |

Nenhum passo estourou o tempo-limite (código 124 não ocorreu). A suíte legada (~49 arquivos vermelhos pré-existentes) NÃO foi rodada, como combinado.

## (h) Por que não há teste ao vivo

O dono recusou contas temporárias em 2026-10-09 e o checador (B1) exigiu que nenhum código desta quick lesse o banco real. Prova = testes com dublê + prova estática do esquema + tsc/eslint/build + conferência do dono no Preview. **NÃO foram rodados** os testes ao vivo existentes (`rls-agenda2*`, suíte legada).

## (i) RISCO RESIDUAL (B1)

A prova estática (`tarefas-agenda-esquema.test.ts`) lê só `supabase/migrations/*.sql` e confirma: as tabelas `tarefas`, `clientes`, `tipos_tarefa` e `profiles` existem; toda coluna citada nos dois selects existe; nenhuma migration remove/renomeia essas colunas ou tabelas; `tarefas.cliente_id` e `tarefas.tipo_tarefa_id` são as únicas chaves para `clientes` e `tipos_tarefa`; `clientes.responsavel` é a única chave para `profiles`; o valor `encerrado` existe no tipo de status. **Ela NÃO prova a sintaxe exata aceita pelo PostgREST** (embutido com `!inner`, filtro em coluna embutida como `clientes.status_acompanhamento`, `or` com `and(...)` aninhado, contagem com `head`) **nem as permissões reais.** A única prova ao vivo é a conferência do dono no Preview da staging, antes da master. Se a parte das tarefas falhar lá, a Agenda mostra as visitas manuais e o aviso "Tarefas do cliente não carregaram.", sem derrubar a tela; esse aviso no Preview é o sinal de que NÃO se deve levar para a master.

## (j) LIMITE CONHECIDO (W4, P-14): acúmulo de tarefas antigas

Ao publicar, aparece de uma vez, em "Atrasado", o acúmulo de tarefas abertas antigas do time (a Agenda antiga estava escondida): para o Vendedor as dele, para o Supervisor as do time inteiro. Tarefa aberta com mais de 90 dias de atraso não aparece na Lista nem conta no menu (continua na ficha e no calendário, no dia dela). O número é a constante `LIMITE_DIAS_TAREFAS_ATRASADAS` em `lib/agenda2/itens.ts`, ajustável a pedido do dono (30, 60, ou sem limite). Sugestão ao dono: pedir aos vendedores uma "faxina" pela ficha (concluir ou apagar as tarefas antigas que já não fazem sentido) nos primeiros dias.

## (k) Aviso de "visita parecida" (W3, P-10)

O aviso do formulário "Adicionar visita" enxerga as tarefas carregadas, comparando pelo nome EXIBIDO do cliente (Nome Fantasia, senão razão social), sem diferenciar caixa nem espaços, e pela mesma data. Digitar a razão social de um cliente que tem Nome Fantasia NÃO avisa. Visitas que o vendedor já tinha anotado à mão podem aparecer em dobro (a anotada e a da ficha) até ele apagar a anotada. Provado por teste puro (`existeItemParecido` com item de tarefa) e por teste de tela (`Agenda2List` -> formulário). Observação honesta: o teste de tela já passava ao ser escrito (RED) porque o formulário sempre recebeu a lista carregada inteira; ele fica como prova de regressão de que as tarefas carregadas contam.

## (l) Falha parcial (W2, P-08)

Se só a leitura das tarefas falhar, as ações devolvem as visitas manuais com `tarefasFalharam: true` (a marca só existe na falha; no sucesso o resultado é exatamente `{ data }`). A Lista e o calendário mostram "Tarefas do cliente não carregaram." com "Tentar novamente" (cada visão fala da sua leitura). Se a leitura das visitas MANUAIS falhar, continua a tela de erro de hoje.

## (m) Tamanho ACEITO (B2, P-13)

Um plano só, 6 tarefas, 23 arquivos de código/teste, aceito pelo orquestrador em nome do dono por ser uma funcionalidade majoritariamente mecânica de leitura (sem banco novo, sem escrita nova), mesmo aceite de quicks anteriores (ex.: 261009-npp).

## (n) Proteção do Preview (W5)

**NÃO confirmada por este executor** (não tenho acesso à Vercel). Antes de abrir ou compartilhar o link do Preview da staging, é preciso confirmar em Vercel -> projeto RAIAR -> Settings -> Deployment Protection que a proteção das implantações de Preview (Vercel Authentication) está LIGADA: o Preview usa o MESMO banco da produção e mostra dados reais de clientes e vendedores. Quem confirmou: pendente (orquestrador/dono).

## (o) Instrução ao orquestrador

Sem migration, não há ordem de banco a respeitar. Enviar os commits para a branch `staging` (nunca direto para `master`), confirmar a proteção do Preview, conferir o Preview (checklist abaixo) e só depois levar para `master`.

## (p) Como voltar atrás

Reverter os commits `feat(quick-261103-j1v)` (`711beb5`, `f7dfe50`, `0458f34`, `d0e3fcb`) e publicar. Nada no banco para desfazer. Os commits `test(...)` podem ficar ou ser revertidos junto.

## (q) Linha de coautoria

Todo commit termina com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Checklist do dono para o Preview da staging (em português simples)

Faça isto como Supervisor, só olhando (não conclua, não mude data e não apague tarefas reais; não tire foto nem compartilhe a tela fora da empresa):

1. Abra a Agenda. Na Lista, veja se as tarefas com data das fichas aparecem com a etiqueta "Tarefa do cliente", o tipo (ex.: "Visitar"), o nome do cliente e o nome do vendedor.
2. Clique em Semana e depois em Mês: as tarefas devem aparecer no dia certo, com um ícone de tarefa.
3. Em uma tarefa, clique em "Abrir ficha": deve abrir a ficha do cliente certo; ao fechar, a Agenda continua normal.
4. Confira que as visitas anotadas à mão continuam iguais.
5. Confira que o número ao lado de "Agenda" no menu aparece normalmente.
6. É ESPERADO ver em "Atrasado" muitas tarefas antigas do time (até 90 dias de atraso): é o acúmulo que estava escondido.
7. NÃO deve aparecer o aviso "Tarefas do cliente não carregaram.". Se aparecer, a parte nova não está funcionando no banco real: avise e NÃO leve para a master.
8. Opcional, só se um vendedor tiver uma tarefa que ele REALMENTE já fez: concluir pela Agenda e conferir na ficha que a caixinha ficou marcada e que o histórico registrou "Tarefa marcada como concluída".

Antes de tudo: confirme na Vercel que a proteção do Preview (Vercel Authentication) está LIGADA.

## Task Commits

1. **Task 1 (checkpoint de decisão)** — aprovado pelo dono em chat; sem commit de código (plano commitado como `81bd7ba`, docs).
2. **Task 2** — `9c79a7f` (test RED), `711beb5` (feat GREEN)
3. **Task 3** — `ed8c68a` (test RED), `f7dfe50` (feat GREEN)
4. **Task 4** — `4d905a5` (test RED), `0458f34` (feat GREEN)
5. **Task 5** — `0d98155` (test RED), `d0e3fcb` (feat GREEN)
6. **Task 6** — gate sem commit de código; SUMMARY e STATE em commit de docs separado.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Guarda de fonte existente proíbe a função de leitura de data em `lib/agenda2/itens.ts`**
- **Found during:** Task 2 (GREEN)
- **Issue:** `limiteInferiorTarefasAbertas` foi planejada com `parseISO + addDays + chaveDoDia`, mas `tests/agenda2/itens.test.ts` ("fonte-sem-data-propria") exige que o texto do arquivo não contenha `parseISO` (nem `new Date(<argumento>)`); o plano também exigia esse arquivo verde sem edição.
- **Fix:** usei `parse(hojeSaoPaulo, "yyyy-MM-dd", new Date())` + `addDays` + `chaveDoDia` (formato fixo, data local, mesma regra de não usar o construtor cru de data com texto) e documentei o porquê no JSDoc. Testes pedidos ("2026-11-03" -> "2026-08-05"; virada de ano) passam; `itens.test.ts` segue verde sem edição.
- **Files modified:** lib/agenda2/itens.ts
- **Commit:** 711beb5

**2. [Rule 2 - Tipagem] Campo `tarefasFalharam?: undefined` também na variante de erro de `GetAgenda2Result`**
- **Found during:** Task 3
- **Issue:** acessar `resultado.tarefasFalharam` numa união exigiria narrowing em todo teste/componente.
- **Fix:** a variante de sucesso tem `tarefasFalharam?: true` (como no contrato) e a de erro declara `tarefasFalharam?: undefined`, só tipagem, sem mudança de comportamento (no sucesso pleno o objeto continua exatamente `{ data }`).
- **Files modified:** app/actions/agenda2.ts
- **Commit:** f7dfe50

Fora isso: plano executado como escrito. Nenhum dos 3 limites de tentativas de correção foi atingido. Nenhum gate de autenticação.

## Known Stubs

Nenhum. Os valores `bairro: ""`, `oQueFazer: null` e `oQueFoiFeito: null` dos itens de tarefa são intencionais (cliente não tem coluna de bairro; tarefa não tem os textos da visita manual) e a tela os trata (o cartão mostra o tipo no lugar do bairro).

## Threat Flags

Nenhuma superfície nova fora do `<threat_model>` do plano. A única leitura nova de dado pessoal da equipe (nomes de membros, só para o Supervisor, em `app/(app)/agenda-2/page.tsx`) já estava prevista (T-j1v-04, P-05) e é a mesma que /ganhos já faz.

## Self-Check: PASSED

- Arquivos criados existem: lib/supabase/queries/agenda2Tarefas.ts, tests/agenda2/itens-tarefas.test.ts, tests/agenda2/agenda2-tarefas-query.test.ts, tests/agenda2/tarefas-agenda-esquema.test.ts, tests/agenda2/tarefas-revalida-agenda.test.ts.
- Commits existem no histórico: 81bd7ba, 9c79a7f, 711beb5, ed8c68a, f7dfe50, 4d905a5, 0458f34, 0d98155, d0e3fcb.
- Guarda de escopo: OK (23 arquivos, nada em supabase/, Agenda antiga sem diff); `.planning/config.json` fora de todos os commits.
