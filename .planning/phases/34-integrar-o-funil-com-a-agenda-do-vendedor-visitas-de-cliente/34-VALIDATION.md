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
| **Full suite command** | `npx vitest run tests/agenda2 tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/cliente-card-setas-etapa.test.tsx tests/clientes/sugerir-tarefa-dialog.test.tsx` (lista direcionada — NÃO usar `npm test`) |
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
| (preenchido pelo planner) | | | D-01, D-02, D-04, D-05, D-BADGE, Zod, Privacidade, Isolamento | LGPD | leitura mínima, sem dado novo, RLS intacta | unit/render | ver RESEARCH.md | ✅ / ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `tests/clientes/sugerir-tarefa-dialog.test.tsx` — D-05 (dados 100% inventados)
- [ ] Estender o construtor encadeável de `tests/agenda2/agenda2-tarefas-query.test.ts` com o método `is`
- [ ] Teste de validação zod de `adicionarTarefa` / `atualizarDataTarefa`
- [ ] Passo de gate "guarda de escopo" (`git diff --stat` em `supabase/`, `app/actions/funil.ts`)
- [ ] Decisão do dono sobre teste de RLS AO VIVO (sem ela: prova estática + dublê, como em j1v)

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
