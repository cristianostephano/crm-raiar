---
status: complete
quick_id: 261217-i0c
date: 2026-12-17
---

# Quick 261217-i0c — Etapa final renomeada

"1ª venda concluída" agora aparece como **Aguardando primeiro Pedido** (rótulo em `lib/funil/etapas.ts`, tooltip, 2 mensagens de erro, comentários, CLAUDE.md e 3 testes). Chave interna, regras de ganho, banco e migrations intactos. Testes direcionados: 3 arquivos / 36 testes passaram; tsc ok. Pendente: conferir no link da staging; master só com OK do dono.

Observação: mensagens de erro vindas das funções SQL (ex.: ao encerrar fora da etapa final) ainda citam o nome antigo; trocá-las exige nova migration (não pedida).
