---
phase: 34
slug: integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-15
---

# Phase 34 — Validation Strategy

> Contrato de validação da fase, derivado de `34-RESEARCH.md` (## Validation Architecture).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest ^4.1.10 (jsdom p/ `*.test.tsx`, node p/ `*.test.ts`) + Testing Library |
| **Config file** | `vitest.config.ts` |
| **Quick run command** | `npx vitest run tests/agenda2/itens-tarefas.test.ts tests/agenda2/agenda2-tarefas-query.test.ts` |
| **Full suite command** | `npx vitest run tests/agenda2 tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/cliente-card-setas-etapa.test.tsx tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/sugerir-tarefa-dialog.test.tsx tests/clientes/kanban-sugestao-tarefa.test.tsx tests/clientes/etapa-adjacente.test.ts --exclude "tests/agenda2/rls-*.test.ts"` (lista direcionada; os `rls-*` escrevem no banco real e ficam fora — NÃO usar `npm test`) |
| **Gate extra** | `npx tsc --noEmit` ; `npx eslint --max-warnings 0 <arquivos tocados>` ; `npm run build` |
| **Estimated runtime** | ~283 s (lista direcionada, precedente j1v) |

---

## Sampling Rate

- **After every task commit:** `npx vitest run <arquivos do bloco tocado>`
- **After every plan wave:** lista direcionada + `npx tsc --noEmit`
- **Before `/gsd-verify-work`:** lista direcionada verde, tsc limpo, eslint limpo, `npm run build` ok, guarda de escopo (`git diff` vazio em `supabase/` e `app/actions/funil.ts`)
- **Max feedback latency:** ~30 s por arquivo de teste

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 34-01-T1 | 01 | 1 | D-01, D-02 | T-34-03 | item sem data cai em "hoje", nunca atrasado; limite de 90 dias intacto; sem `parseISO`/`new Date(texto)` em `lib/agenda2/itens.ts` | unit (TDD) | `npx vitest run tests/agenda2/itens-tarefas.test.ts tests/agenda2/itens.test.ts tests/agenda2/limites-sincronizados.test.ts` | ✅ (estende) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-01-T2 | 01 | 1 | D-01, D-06, D-BADGE | T-34-01, T-34-02, T-34-03, T-34-04, T-34-27, T-34-28 | mesma lista de colunas (minimização); sem rpc/insert/update/delete/log/chave de serviço/cliente administrativo; clientes perdidos e encerrados fora das 4 consultas pelo mesmo filtro `not ... in` "(encerrado,perdido)" (D-06, caso `paridade`); selo continua só do próprio vendedor e é filtro de APRESENTAÇÃO que só estreita a RLS (caso `selo-so-estreita`); falha do selo vira 0 no layout (caso existente "tarefas-falham", sem edição); leitura nova e constantes de status não exportadas | unit com dublê (TDD) | `npx vitest run tests/agenda2/agenda2-tarefas-query.test.ts tests/agenda2/agenda2-actions.test.ts tests/agenda2/app-layout-contagem.test.tsx` + `npx tsc --noEmit` + script node de exports/proibidos/D-06 (4 ocorrências do filtro, sem exclusão de status por `neq`) | ✅ (estende; método `is` no dublê) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-01-T3 | 01 | 1 | Isolamento (D-01, D-06, D-BADGE) | T-34-01, T-34-27 | as 4 regras de acesso de `tarefas` e a de leitura de `clientes` seguem as da 0002 (afirmado por predicado — toda regra encontrada está na 0002 com nome conhecido —, sem número fixo; medição de 2026-12-15 copiada no SUMMARY); nenhuma desativação de RLS; `data_conclusao` anulável; enum `status_acompanhamento_enum` contém 'perdido' (valor real do filtro de D-06) | estático (migrations) | `npx vitest run tests/agenda2/tarefas-agenda-esquema.test.ts` | ✅ (estende) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-02-T1 | 02 | 1 | Zod (D-01, D-05) | T-34-05, T-34-06 | uuid e data AAAA-MM-DD válida; mensagens fixas sem eco do valor; schema puro | unit (TDD) | `npx vitest run tests/agenda2/tarefas-validacao.test.ts` + script node (schema puro) | ❌ W0 → criado na própria tarefa | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-02-T2 | 02 | 1 | Zod (D-01, D-05) | T-34-05, T-34-06, T-34-07, T-34-08 | recusa antes do banco (createClient não chamado), retorno `generic` sem eco, contrato `TarefaResult` igual, RLS segue a fronteira (0 linhas → `nao_encontrada`) | unit com dublê (TDD) | `npx vitest run tests/agenda2/tarefas-validacao.test.ts tests/agenda2/tarefas-revalida-agenda.test.ts` + `npx tsc --noEmit` | ✅ (estende; ids uuid inventados) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-03-T1 | 03 | 1 | D-05, D-07, D-08 | T-34-13 | regra pura: mesma coluna e entrada em "1ª venda concluída" (D-08, constante `SUGERIR_TAREFA_NA_ETAPA_FINAL = false`) não sugerem; sem exceção por papel — a regra não recebe papel (D-07, casos todos-os-pares e sem-papel) | unit (TDD) | `npx vitest run tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/etapa-adjacente.test.ts` | ❌ W0 → criado na própria tarefa | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-03-T2 | 03 | 1 | D-05, D-04 | T-34-09, T-34-10, T-34-11, T-34-12 | nada criado sem clique; "Agora não"/Esc não gravam; tipo e data obrigatórios; uma chamada só; qualquer tipo ativo ("Reunião" criado pelo dono em Configurações, sem migration); sem campo de texto livre; sem log | render (TDD) | `npx vitest run tests/clientes/sugerir-tarefa-dialog.test.tsx` + tsc + eslint + script node (sem texto livre/log) | ❌ W0 → criado na própria tarefa | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-04-T1 | 04 | 2 | D-01, D-09 | T-34-15, T-34-17 | etiqueta "Sem data — defina uma" sem acento de atraso; "Definir data" só com `podeAlterar` | render (TDD) | `npx vitest run tests/agenda2/agenda2-item-row.test.tsx` | ✅ (estende) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-04-T2 | 04 | 2 | D-01, D-09 | T-34-15 | repasse de `onDefinirData` à visão Dia e ao diálogo do dia; Semana/Mês intocados (decisão do dono D-09) | render (TDD) | `npx vitest run tests/agenda2/agenda2-calendario-dia.test.tsx tests/agenda2/agenda2-calendario.test.tsx tests/agenda2/agenda2-calendario-mes.test.tsx tests/agenda2/agenda2-calendario-semana.test.tsx` | ✅ (estende) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-04-T3 | 04 | 2 | D-01, D-09 | T-34-14, T-34-16 | grava pela mesma ação da ficha (`atualizarDataTarefa`), recarrega, erro com mensagem fixa; Supervisor sem botão; desfazer conclusão de sem data só na ficha (D-09) | render/integração (TDD) | `npx vitest run tests/agenda2/agenda2-list.test.tsx tests/agenda2/agenda2-calendario-integracao.test.tsx tests/agenda2/agenda2-item-row.test.tsx tests/agenda2/agenda2-calendario-dia.test.tsx` + tsc + eslint | ✅ (estende; dublê ganha `atualizarDataTarefa`) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-05-T1 | 05 | 2 | D-05, D-07, D-08 | T-34-18, T-34-19, T-34-20, T-34-21 | janela só depois de movimento confirmado (setas); Supervisor TAMBÉM abre (D-07); falha e entrada em "1ª venda concluída" (D-08) não abrem; "Agora não" não grava e não desfaz; `moverCard` uma vez | integração render (TDD) | `npx vitest run tests/clientes/kanban-sugestao-tarefa.test.tsx tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/cliente-card-setas-etapa.test.tsx` | ❌ W0 → criado na própria tarefa | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-05-T2 | 05 | 2 | D-05 | T-34-18, T-34-21 | mesma função nos dois pontos de movimento (arrastar + setas); exatamente 2 `await moverCard(`; a sugestão nunca mexe no estado do funil | estático + unit (TDD) | `npx vitest run tests/clientes/kanban-sugestao-tarefa.test.tsx tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/sugerir-tarefa-dialog.test.tsx` + tsc + eslint + script node (contagens) | ✅ (criado em 34-05-T1) | ✅ green (gate 34-06: 33 arquivos / 522 testes verdes) |
| 34-06-T1 | 06 | 3 | D-02, D-03, D-04, D-05, D-06, D-08, Privacidade, Isolamento | T-34-24, T-34-25, T-34-26, T-34-29 | guarda de escopo (`supabase/`, `app/actions/funil.ts`, Agenda antiga sem diff); lista de colunas igual à base; sem log/HTML cru/texto livre; D-06 (lista encerrado+perdido e 4 ocorrências do filtro); D-08 (constante da etapa final = false); dados de teste sem formato de CPF/CNPJ/telefone/e-mail; `config.json` fora dos commits; nenhum `rls-*` novo; roteiro do Preview começando pelo selo com critério por papel (vendedor: ≠ 0 e igual aos pendentes de Hoje + Atrasado; Supervisor: só os clientes dele, divergência esperada), regra objetiva de bloqueio (selo 0 com tarefas pendentes do mesmo vendedor ⇒ não promover), smoke anônimo opcional de sintaxe e fallbacks | gate | lista direcionada (abaixo) + `npx tsc --noEmit` + `npx eslint --max-warnings 0 <tocados>` + `npm run build` + script node de privacidade/D-02/D-06/D-08 (imprime "OK privacidade + D-02 + D-06 + D-08") | ✅ | ✅ green (escopo vazio; tsc 0; eslint 0; build 0; privacidade/D-02/D-06/D-08 OK; Preview/selo fica para o orquestrador) |
| 34-06-T2 | 06 | 3 | D-04 (OQ-1), OQ-7, D-06..D-09 (só conferência), deploy | T-34-22, T-34-23 | passo do dono OQ-7: SQL agregado rodado ANTES de escolher enviar-para-staging (número alto → o dono decide; sem mitigação de código); passo do dono OQ-1: "Reunião" criado em Configurações ANTES de conferir o Preview (sem migration, D-04); D-06..D-09 registradas como decisões já tomadas; Vercel Authentication confirmada; executor nunca faz push | checkpoint:decision | script node confere no 34-06-SUMMARY.md a decisão e as chaves OQ-1, OQ-7, "Reunião", Vercel Authentication, D-06..D-09 | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] `tests/clientes/sugerir-tarefa-dialog.test.tsx` — D-05 (dados 100% inventados) → criado em 34-03-T2 (RED primeiro)
- [x] `tests/clientes/sugestao-tarefa-regra.test.ts` — regra pura D-05/D-07/D-08 (decisões do dono) → criado em 34-03-T1
- [x] `tests/clientes/kanban-sugestao-tarefa.test.tsx` — integração do Kanban + guarda estática → criado em 34-05-T1/T2
- [x] Estender o construtor encadeável de `tests/agenda2/agenda2-tarefas-query.test.ts` com o método `is` (dublê por consulta) → 34-01-T2
- [x] Teste de validação zod de `adicionarTarefa` / `atualizarDataTarefa` (`tests/agenda2/tarefas-validacao.test.ts`) → criado em 34-02-T1/T2
- [x] Passo de gate "guarda de escopo" (`git diff --stat` em `supabase/`, `app/actions/funil.ts`, Agenda antiga) → 34-06-T1
- [ ] Decisão do dono sobre teste de RLS AO VIVO (sem ela: prova estática + dublê, como em j1v) → 34-06-T2 (padrão: não)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| PRIMEIRO PASSO do Preview — selo por papel: VENDEDOR de teste (com ao menos uma tarefa aberta) → selo ≠ 0 e igual aos itens pendentes de "Hoje" + "Atrasado" da Lista dele; SUPERVISOR → selo conta só os clientes dele, Agenda mostra o time (selo menor, inclusive 0, é divergência esperada — não é defeito) | D-BADGE | A sintaxe `or=(data_conclusao.is.null,and(...))` só é provada pelo banco real (o dublê não executa PostgREST); recusa vira 0 silencioso no menu (`Promise.allSettled` no layout). Smoke anônimo opcional só de leitura (passo 0 do roteiro, sem dado pessoal na URL, sem dependência nova) prova só a sintaxe; não rodado/INCONCLUSIVO ⇒ o Preview é o único detector | REGRA OBJETIVA: selo 0 (ou só as visitas manuais) enquanto a Agenda mostra tarefas pendentes do MESMO vendedor, ou smoke RECUSADA ⇒ NÃO promover para `master`; fallback = plano de ajuste com duas contagens `head` somadas (mesmo filtro de dono e de status) |
| Aviso "Tarefas do cliente não carregaram." ausente | D-01, D-06 | Leitura sem data e filtro `not.in.(encerrado,perdido)` em recurso embutido só provados no banco real | Se aparecer: NÃO promover; fallback = trocar o `not ... in` por duas exclusões de igualdade negada (mesma regra) |
| Tarefa de cliente Perdido fora da Agenda e do selo; continua na ficha | D-06 | Dado real no Preview | Abrir a ficha de um cliente perdido com tarefa aberta e conferir que ela não está na Agenda |
| Conferir o Preview da `staging` (Agenda com "Sem data", "Definir data" na Lista/Dia/diálogo do dia, sugestão ao mover cartão para vendedor e Supervisor, nada na "1ª venda concluída", tipo "Reunião" disponível) | D-01, D-04, D-05, D-07, D-08, D-09 | Preview usa dados reais; só confere visual/fluxo | Roteiro completo no human-check do 34-06-T1; "Reunião" precisa ter sido criado pelo dono em Configurações antes |
| SQL agregado de tarefas abertas sem data (só números) | OQ-7 | Exige acesso do dono à produção | Rodado pelo dono ANTES de escolher enviar-para-staging (checkpoint 34-06-T2); número alto → o dono decide, sem mitigação de código nesta fase |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s por arquivo
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
