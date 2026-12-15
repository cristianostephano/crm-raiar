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
| 34-01-T1 | 01 | 1 | D-01, D-02 | T-34-03 | item sem data cai em "hoje", nunca atrasado; limite de 90 dias intacto; sem `parseISO`/`new Date(texto)` em `lib/agenda2/itens.ts` | unit (TDD) | `npx vitest run tests/agenda2/itens-tarefas.test.ts tests/agenda2/itens.test.ts tests/agenda2/limites-sincronizados.test.ts` | ✅ (estende) | ⬜ pending |
| 34-01-T2 | 01 | 1 | D-01, D-BADGE | T-34-01, T-34-02, T-34-03, T-34-04 | mesma lista de colunas (minimização); sem rpc/insert/update/delete/log/chave de serviço; selo continua só do próprio vendedor; leitura nova não exportada | unit com dublê (TDD) | `npx vitest run tests/agenda2/agenda2-tarefas-query.test.ts tests/agenda2/agenda2-actions.test.ts tests/agenda2/app-layout-contagem.test.tsx` + `npx tsc --noEmit` + script node de exports/proibidos | ✅ (estende; método `is` no dublê) | ⬜ pending |
| 34-01-T3 | 01 | 1 | Isolamento (D-01, D-BADGE) | T-34-01 | as 4 regras de acesso de `tarefas` e a de leitura de `clientes` seguem as da 0002; nenhuma desativação de RLS; `data_conclusao` anulável | estático (migrations) | `npx vitest run tests/agenda2/tarefas-agenda-esquema.test.ts` | ✅ (estende) | ⬜ pending |
| 34-02-T1 | 02 | 1 | Zod (D-01, D-05) | T-34-05, T-34-06 | uuid e data AAAA-MM-DD válida; mensagens fixas sem eco do valor; schema puro | unit (TDD) | `npx vitest run tests/agenda2/tarefas-validacao.test.ts` + script node (schema puro) | ❌ W0 → criado na própria tarefa | ⬜ pending |
| 34-02-T2 | 02 | 1 | Zod (D-01, D-05) | T-34-05, T-34-06, T-34-07, T-34-08 | recusa antes do banco (createClient não chamado), retorno `generic` sem eco, contrato `TarefaResult` igual, RLS segue a fronteira (0 linhas → `nao_encontrada`) | unit com dublê (TDD) | `npx vitest run tests/agenda2/tarefas-validacao.test.ts tests/agenda2/tarefas-revalida-agenda.test.ts` + `npx tsc --noEmit` | ✅ (estende; ids uuid inventados) | ⬜ pending |
| 34-03-T1 | 03 | 1 | D-05 (OQ-3, OQ-4) | T-34-13 | regra pura: mesma coluna/etapa final/Supervisor não sugerem por padrão; constantes trocáveis | unit (TDD) | `npx vitest run tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/etapa-adjacente.test.ts` | ❌ W0 → criado na própria tarefa | ⬜ pending |
| 34-03-T2 | 03 | 1 | D-05, D-04 | T-34-09, T-34-10, T-34-11, T-34-12 | nada criado sem clique; "Agora não"/Esc não gravam; tipo e data obrigatórios; uma chamada só; qualquer tipo ativo; sem campo de texto livre; sem log | render (TDD) | `npx vitest run tests/clientes/sugerir-tarefa-dialog.test.tsx` + tsc + eslint + script node (sem texto livre/log) | ❌ W0 → criado na própria tarefa | ⬜ pending |
| 34-04-T1 | 04 | 2 | D-01 | T-34-15, T-34-17 | etiqueta "Sem data — defina uma" sem acento de atraso; "Definir data" só com `podeAlterar` | render (TDD) | `npx vitest run tests/agenda2/agenda2-item-row.test.tsx` | ✅ (estende) | ⬜ pending |
| 34-04-T2 | 04 | 2 | D-01 (OQ-5) | T-34-15 | repasse de `onDefinirData` à visão Dia e ao diálogo do dia; Semana/Mês intocados | render (TDD) | `npx vitest run tests/agenda2/agenda2-calendario-dia.test.tsx tests/agenda2/agenda2-calendario.test.tsx tests/agenda2/agenda2-calendario-mes.test.tsx tests/agenda2/agenda2-calendario-semana.test.tsx` | ✅ (estende) | ⬜ pending |
| 34-04-T3 | 04 | 2 | D-01 (OQ-6) | T-34-14, T-34-16 | grava pela mesma ação da ficha (`atualizarDataTarefa`), recarrega, erro com mensagem fixa; Supervisor sem botão | render/integração (TDD) | `npx vitest run tests/agenda2/agenda2-list.test.tsx tests/agenda2/agenda2-calendario-integracao.test.tsx tests/agenda2/agenda2-item-row.test.tsx tests/agenda2/agenda2-calendario-dia.test.tsx` + tsc + eslint | ✅ (estende; dublê ganha `atualizarDataTarefa`) | ⬜ pending |
| 34-05-T1 | 05 | 2 | D-05 | T-34-18, T-34-19, T-34-20 | janela só depois de movimento confirmado (setas); falha/Supervisor/etapa final não abrem; "Agora não" não grava e não desfaz; `moverCard` uma vez | integração render (TDD) | `npx vitest run tests/clientes/kanban-sugestao-tarefa.test.tsx tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/cliente-card-setas-etapa.test.tsx` | ❌ W0 → criado na própria tarefa | ⬜ pending |
| 34-05-T2 | 05 | 2 | D-05 | T-34-18, T-34-21 | mesma função nos dois pontos de movimento (arrastar + setas); exatamente 2 `await moverCard(`; a sugestão nunca mexe no estado do funil | estático + unit (TDD) | `npx vitest run tests/clientes/kanban-sugestao-tarefa.test.tsx tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/sugestao-tarefa-regra.test.ts tests/clientes/sugerir-tarefa-dialog.test.tsx` + tsc + eslint + script node (contagens) | ✅ (criado em 34-05-T1) | ⬜ pending |
| 34-06-T1 | 06 | 3 | D-02, D-03, D-04, D-05, Privacidade, Isolamento | T-34-24, T-34-25, T-34-26 | guarda de escopo (`supabase/`, `app/actions/funil.ts`, Agenda antiga sem diff); lista de colunas igual à base; sem log/HTML cru/texto livre; dados de teste sem formato de CPF/CNPJ/telefone/e-mail; `config.json` fora dos commits; nenhum `rls-*` novo | gate | lista direcionada (abaixo) + `npx tsc --noEmit` + `npx eslint --max-warnings 0 <tocados>` + `npm run build` + script node de privacidade | ✅ | ⬜ pending |
| 34-06-T2 | 06 | 3 | D-04 (OQ-1), OQ-7, deploy | T-34-22, T-34-23 | decisão do dono antes da staging; Vercel Authentication confirmada; executor nunca faz push | checkpoint:decision | script node confere a decisão registrada no 34-06-SUMMARY.md | n/a | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/clientes/sugerir-tarefa-dialog.test.tsx` — D-05 (dados 100% inventados) → criado em 34-03-T2 (RED primeiro)
- [ ] `tests/clientes/sugestao-tarefa-regra.test.ts` — regra pura D-05/OQ-3/OQ-4 → criado em 34-03-T1
- [ ] `tests/clientes/kanban-sugestao-tarefa.test.tsx` — integração do Kanban + guarda estática → criado em 34-05-T1/T2
- [ ] Estender o construtor encadeável de `tests/agenda2/agenda2-tarefas-query.test.ts` com o método `is` (dublê por consulta) → 34-01-T2
- [ ] Teste de validação zod de `adicionarTarefa` / `atualizarDataTarefa` (`tests/agenda2/tarefas-validacao.test.ts`) → criado em 34-02-T1/T2
- [ ] Passo de gate "guarda de escopo" (`git diff --stat` em `supabase/`, `app/actions/funil.ts`, Agenda antiga) → 34-06-T1
- [ ] Decisão do dono sobre teste de RLS AO VIVO (sem ela: prova estática + dublê, como em j1v) → 34-06-T2 (padrão: não)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Conferir o Preview da `staging` (Agenda com "Sem data", sugestão ao mover cartão, selo) | D-01, D-05, D-BADGE | Preview usa dados reais; só confere visual/fluxo | Abrir o link do Preview, mover um cartão, ver a Agenda de hoje |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 30s por arquivo
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
