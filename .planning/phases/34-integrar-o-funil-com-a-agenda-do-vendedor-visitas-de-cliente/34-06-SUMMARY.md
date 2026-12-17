---
phase: 34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente
plan: 06
subsystem: verificacao-e-deploy
tags: [gate, lgpd, staging, vercel, checkpoint, deploy]

requires:
  - phase: 34-01..34-05
    provides: leitura das tarefas na Agenda, validação, regra e janela de sugestão, "Definir data", fiação no Kanban
provides:
  - "Gate final verde (escopo, testes direcionados, tsc, eslint, build, privacidade/D-02/D-06/D-08)"
  - "Decisão do dono registrada: enviar-para-staging, depois confirmada com 'Criar Reunião e publicar'"
  - "Tipo de tarefa 'Reunião' criado em produção por Configurações (sem migration, sem código)"
  - "Fase 34 publicada: staging conferida, depois master (mesmo commit f994cf9)"
affects: []

tech-stack:
  added: []
  patterns:
    - "Fluxo de deploy do CLAUDE.md: master -> staging -> Preview conferido -> OK do dono -> master"

key-files:
  created: []
  modified:
    - .planning/phases/34-integrar-o-funil-com-a-agenda-do-vendedor-visitas-de-cliente/34-VALIDATION.md

key-decisions:
  - "Decisão do dono (checkpoint 34-06-T2): enviar-para-staging (resposta literal: 'Enviar à staging'); a pergunta final, depois da conferência do Preview, foi respondida com 'Criar Reunião e publicar'"
  - "OQ-7 resolvido pela leitura da Agenda real no Preview em vez do SQL agregado (o dono não usa termos técnicos e pediu para o assistente fazer o que pudesse)"
  - "OQ-1: tipo 'Reunião' criado pelo assistente com aprovação explícita do dono, pela tela Configurações > Tipos de tarefa"
  - "Teste ao vivo das regras do banco (RLS): não feito (padrão 'não')"

requirements-completed: [D-03, D-04, D-05, D-01, D-02, D-06, D-07, D-08, D-09, D-BADGE]

coverage:
  - id: G1
    description: "Gate final: nada fora do escopo mudou; testes direcionados, tipos, lint, build e guardas de privacidade verdes"
    requirement: "D-02, D-03, D-04, D-06, D-08"
    verification:
      - kind: other
        ref: "commit f994cf9 (34-VALIDATION.md) — 33 arquivos / 522 testes, tsc 0, eslint limpo, build ok, script de privacidade OK"
        status: pass
    human_judgment: false
  - id: G2
    description: "Decisão do dono registrada e deploy staging -> Preview -> master feito pelo fluxo do CLAUDE.md"
    verification: []
    human_judgment: true
    rationale: "Decisão de publicação e conferência do Preview real são do dono; o selo do vendedor e a janela do Kanban com movimento real não puderam ser conferidos (ver 'Itens não verificados')"

duration: n/a (checkpoint com o dono)
completed: 2026-12-17
status: complete
---

# Phase 34 Plan 06: Gate final, decisão do dono e publicação Summary

**Gate final verde (escopo, 33 arquivos / 522 testes, tsc, eslint, build, privacidade) e decisão do dono `enviar-para-staging`: Preview conferido como Supervisor, tipo "Reunião" criado, Vercel Authentication confirmada e a fase publicada em `master` (f994cf9).**

## Resultado do gate (Tarefa 1, commit f994cf9)

- Guarda de escopo vazia: nada em `supabase/`, `app/actions/funil.ts` nem na Agenda antiga.
- `.planning/config.json` fora dos commits da fase; nenhum teste `rls-*` novo.
- Testes direcionados: 33 arquivos / 522 testes verdes (sem os testes ao vivo `rls-*`).
- `npx tsc --noEmit`: 0 erros. `npx eslint --max-warnings 0`: limpo. `npm run build`: ok.
- Script de privacidade/D-02/D-06/D-08: OK (lista de colunas igual à base, sem log/HTML cru/texto livre, limite de 90 dias intacto, filtro de perdidos e encerrados nas 4 consultas, constante da etapa final = false).
- Nenhum teste contra o banco real foi rodado.

## Decisão do dono (Tarefa 2)

- Resposta literal ao checkpoint: **"Enviar à staging"** — decisão `enviar-para-staging`.
- Depois da conferência do Preview, a pergunta final foi respondida com **"Criar Reunião e publicar"** (OK explícito).
- O dono informou que não entende termos técnicos e pediu que o assistente fizesse sozinho o que pudesse. Por isso os passos que o plano reservava ao dono foram tratados assim:

| Item | Resultado |
|------|-----------|
| OQ-7 (tamanho do "Hoje", SQL agregado) | O dono NÃO rodou o SQL. Substituído pela leitura da Agenda real no Preview, como Supervisor: "Hoje" (74) tinha exatamente 3 tarefas abertas sem data (etiqueta "Sem data — defina uma"), de todos os vendedores juntos. É o número equivalente e é pequeno; nenhuma decisão de adiar. |
| OQ-1 (tipo "Reunião") | NÃO existia (só "Visitar" e "Mandar mensagem"; nenhum inativo). Com aprovação explícita do dono, o assistente criou em 2026-12-17 por Configurações > Tipos de tarefa, na conta de Supervisor do dono, no Preview. Resultado "Reunião adicionado", 3 tipos ativos. Sem migration e sem código (D-04). O dono pode desativar depois. |
| Item 6 (Vercel Authentication) | Confirmada LIGADA: um pedido anônimo ao endereço do Preview foi redirecionado (HTTP 302) para o login da Vercel (sso-api); o dono então entrou na Vercel e no CRM no painel do navegador do aplicativo. |
| Teste ao vivo das regras do banco | Não feito (padrão "não"); a prova segue estática + dublê. |
| D-06, D-07, D-08, D-09 | Registradas como decisões do dono de 2026-12-15, já aplicadas; não foram perguntadas de novo. |
| Item 4 (Supervisor vê o time) | Mostrado ao dono no checkpoint; sem objeção. |

## Conferência do Preview (somente leitura, como Supervisor)

Endereço da staging: https://crm-raiar-git-staging-raiar.vercel.app

- Agenda carregou sem o aviso "Tarefas do cliente não carregaram."
- Seções: Atrasado (227), Hoje (74), Próximos dias (1574).
- 3 itens com a etiqueta "Sem data — defina uma" dentro de Hoje.
- 0 botões "Definir data" para o Supervisor (esperado).
- Nenhum número ao lado de "Agenda" no menu do Supervisor — coerente com o selo contar só os clientes do próprio Supervisor (pode ser 0).
- Teste anônimo opcional de sintaxe (passo 0 do roteiro): as duas sintaxes novas voltaram "ACEITA (0 linhas como anonimo)"; nenhum RECUSADA, nenhum ALERTA.

## Itens não verificados (explícito)

- Critério do selo na visão do VENDEDOR (número ao lado de "Agenda" igual a Hoje + Atrasado pendentes): não verificado, não havia login de vendedor disponível.
- Botão "Definir data" na visão do vendedor: não verificado.
- Janela "Quer marcar uma tarefa com data?" com movimento real de cartão no Funil: não verificada no Preview (gravaria dados reais de cliente); coberta apenas pelos testes automatizados.

Recomendação registrada para o dono: no dia seguinte, pedir a um vendedor que compare o número ao lado de "Agenda" com os itens pendentes de Hoje + Atrasado. Se mostrar 0 enquanto a Agenda tem pendentes, aplicar o fallback documentado (duas contagens somadas / duas exclusões de igualdade negada) em um plano de ajuste curto.

## Fluxo de deploy executado (CLAUDE.md)

1. Com o gate verde, o orquestrador enviou `master` para `staging` (c14fe37..f994cf9); o Preview da Vercel compilou com sucesso.
2. Preview conferido como acima; dono respondeu "Criar Reunião e publicar".
3. Tipo "Reunião" criado; o orquestrador enviou `master` (c14fe37..f994cf9, fast-forward, o mesmo commit testado na staging). 38 commits locais foram publicados.
4. Deploy de produção da Vercel terminou com sucesso; o site responde (home 307 para /login, /login 200, /agenda-2 307 para /login).
5. O repositório é público: o diff enviado foi varrido (e-mail, CPF/CNPJ, telefone, chaves) e nada sensível foi encontrado; 3 ocorrências eram só a palavra service_role em texto dizendo que ela NÃO é usada.

O executor deste plano não fez nenhum push.

## Deviations from Plan

**1. [Ajuste de processo] OQ-7 não foi rodado como SQL antes da escolha**
- **Motivo:** o dono não usa termos técnicos e pediu que o assistente fizesse o que pudesse. O critério do plano ("o número foi registrado antes da escolha ou o dono dispensou") foi atendido pela leitura equivalente da Agenda real no Preview (3 tarefas sem data em Hoje), feita depois do envio à staging, antes da publicação em `master`. O número é pequeno, então nada mudou na decisão.
- **Arquivos modificados:** nenhum.

**2. [Ajuste de processo] "Reunião" criado pelo assistente, não pelo dono**
- Com aprovação explícita do dono, pela tela de Configurações (sem migration e sem código — D-04).

Fora isso, plano executado como escrito. Nenhuma correção de código foi necessária no gate.

## LGPD / Privacidade por padrão

- Nenhum dado pessoal novo é coletado ou gravado; nenhuma coluna nova é lida.
- O Supervisor passa a ver em "Hoje" as tarefas sem data do time inteiro (agregado visto no checkpoint, aceito pelo dono); a regra de acesso continua no banco (RLS).
- Nada foi apagado (retenção inalterada).
- Esta SUMMARY não contém nomes de clientes, vendedores ou outros dados pessoais.

## Known Stubs

Nenhum.

## Threat Flags

Nenhum: nenhuma superfície nova além da já avaliada no modelo de ameaças do plano.

## Self-Check: PASSED

- Commit f994cf9 do gate existe no histórico; 34-VALIDATION.md atualizado com o status real.
- Verificação automática da Tarefa 2 (decisão e chaves obrigatórias) executada sobre este arquivo.
