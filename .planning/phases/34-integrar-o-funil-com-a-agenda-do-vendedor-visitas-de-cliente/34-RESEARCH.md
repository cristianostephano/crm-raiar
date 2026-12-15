# Phase 34: Integrar o funil com a Agenda do vendedor - Research

**Researched:** 2026-12-15
**Domain:** Next.js 16 (App Router, Server Actions) + Supabase (PostgREST sob RLS) — leitura de `tarefas` para a Agenda (`/agenda-2`), selo do menu, e sugestão não bloqueante ao mover cartão no Kanban.
**Confidence:** HIGH para o mapa do código existente (tudo lido no repositório); MEDIUM para a sintaxe PostgREST nova (`or` com `is.null`, só provável de verdade no Preview da staging).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Tarefa aberta da ficha SEM `data_conclusao` entra na Agenda como item de HOJE (o dono quer obrigar o vendedor a olhar a tarefa e definir pelo menos uma data). Etiqueta visível "Sem data — defina uma" no item. Não conta como atrasada.
- **D-02:** Limite de 90 dias de atraso para tarefas abertas é MANTIDO (`LIMITE_DIAS_TAREFAS_ATRASADAS = 90`). Mais antigas ficam só na ficha do cliente.
- **D-03:** Visitas de clientes ganhos por frequência/dia fixo NÃO voltam à Agenda por enquanto (mantém Fase 33/AGD-16 e o piloto). Reavaliar quando o dono decidir o futuro das duas agendas.
- **D-04:** Data da reunião do cartão = usar o recurso de TAREFA que já existe (tipo de tarefa "Reunião"/similar com data). NENHUM campo novo no cartão e nenhuma migration para isso.
- **D-05:** Ao mover o cartão de etapa, o sistema apenas SUGERE ("quer marcar uma tarefa com data?"); o vendedor decide. Nada é criado automaticamente. NÃO se mexe em `mover_card_funil` (função mais crítica do funil).

### Claude's Discretion
- Como o item "sem data" é lido (leitura direta de `tarefas` como em j1v, sem migration) e como concluir/definir data ali.
- Texto/forma da sugestão ao mover etapa (diálogo simples, sem bloquear o movimento).
- LGPD: continuar só lendo da tabela `tarefas` (nada copiado), sem novos dados pessoais; selo do menu soma também as sem data de hoje.

### Deferred Ideas (OUT OF SCOPE)
- Visitas automáticas de clientes ganhos (frequência/dia fixo) — depende da decisão final Agenda atual x nova.
- Campo dedicado "Próxima reunião" no cartão — só se tarefa de tipo reunião não bastar.
- Botão para o vendedor limpar/descartar os próprios atrasados em massa.
</user_constraints>

<phase_requirements>
## Phase Requirements

ROADMAP não mapeia IDs (`Requirements: TBD`; Goal ainda é placeholder). Tratamos D-01..D-05 + o selo (domínio, item (e) do CONTEXT) como o conjunto de requisitos. **Goal derivado para o ROADMAP:** "Toda tarefa aberta que o vendedor marcou na ficha/funil aparece na Agenda — inclusive as sem data (como item de hoje, pedindo uma data) — o selo do menu conta essas também, e ao mover um cartão de etapa o sistema sugere (sem obrigar) marcar uma tarefa com data."

| ID | Description | O que o plano DEVE cobrir (Research Support) |
|----|-------------|-----------------------------------------------|
| D-01 | Tarefa aberta sem data = item de HOJE com etiqueta "Sem data — defina uma", não conta como atrasada | (1) segunda leitura de `tarefas` com `data_conclusao IS NULL AND concluida = false` (sem migration); (2) campo `semData` em `Agenda2TarefaInfo`; (3) `agruparAgenda2`/`estaAtrasadoAgenda2` tratam `semData` como "hoje"/nunca atrasado; (4) `Agenda2ItemRow` mostra a etiqueta no lugar da data; (5) caminho para definir a data (botão "Definir data" reaproveitando `atualizarDataTarefa`, ou só "Abrir ficha"); (6) item some do "hoje" ao receber data. Seções "Architecture Patterns" 1-3. |
| D-02 | Limite de 90 dias continua | Nenhuma mudança em `LIMITE_DIAS_TAREFAS_ATRASADAS`/`limiteInferiorTarefasAbertas`. Itens sem data NÃO passam pelo corte de 90 dias (não têm data para "envelhecer"). Teste de regressão: constante continua 90 e a leitura COM data mantém `and(concluida.eq.false,data_conclusao.gte.<limite>)`. |
| D-03 | Visitas de ganhos ficam FORA | Nenhum código novo. Guarda de escopo: `supabase/`, `agenda_do_vendedor()` e Agenda antiga sem diff. |
| D-04 | Data da reunião = tarefa existente, sem campo novo e sem migration | Nenhum código de schema. Plano precisa de (a) a pergunta aberta sobre o tipo "Reunião" não existir nos seeds (OQ-1) e (b) o diálogo de sugestão deixar escolher qualquer tipo. Guarda: `git diff --stat -- supabase/` vazio. |
| D-05 | Mover cartão só SUGERE; nada automático; `mover_card_funil` intocada | Diálogo `SugerirTarefaDialog` montado em `KanbanBoard.tsx`, aberto DEPOIS de `moverCard` devolver sucesso nos DOIS pontos de movimento; cria via `adicionarTarefa` só com clique explícito; dispensável; nunca bloqueia nem desfaz o movimento. `app/actions/funil.ts` e `supabase/` sem diff. |
| D-BADGE | Selo do menu soma também as sem data de hoje | Alterar só a contagem `getTarefasClientePendentesCount` (um `.or(...)` no lugar de `.not/.gte/.lte`), sem consulta nova por página. |
</phase_requirements>

## Summary

A quick task 261103-j1v (em produção desde 2026-12-14) já lê tarefas COM data direto da tabela `tarefas` (sem migration, sob RLS), mescla com as visitas manuais, e mostra Lista/Dia/Semana/Mês com "Concluir/Desmarcar" via `toggleTarefa` e "Abrir ficha" (`ClienteDetailSheet`). O ponto exato que deixa as tarefas sem data de fora é `.not("data_conclusao", "is", null)` em TRÊS lugares de `lib/supabase/queries/agenda2Tarefas.ts` (Lista, calendário, selo). O menor caminho seguro é: manter essas leituras como estão, acrescentar uma leitura pequena das abertas com `data_conclusao IS NULL` para Lista (e para o calendário quando o período inclui hoje), e trocar o filtro de datas do selo por um `or` que inclui `is.null` (zero consulta a mais por página).

O item "sem data" deve ser representado como `Agenda2Item` normal com `data = hoje (São Paulo)` e `tarefa.semData = true`. Assim ordenação, agrupamento por dia, mescla (`mesclarAgenda2PorData`) e corte de 90 dias continuam funcionando sem alteração; só duas funções puras (`agruparAgenda2`, `estaAtrasadoAgenda2`) ganham uma exceção ("semData" nunca é atrasado e é sempre "hoje", mesmo com a tela aberta após a meia-noite), e a linha do cartão troca a data pela etiqueta.

Para a sugestão ao mover etapa existem exatamente dois pontos no cliente (`handleDragEnd` e `handleMoverEtapaAdjacente`, ambos em `components/clientes/KanbanBoard.tsx`) e os dois terminam na MESMA Server Action `moverCard` (`app/actions/funil.ts`), que chama a RPC. O diálogo entra só no cliente, depois do sucesso, reaproveitando `getTiposTarefa()` + `adicionarTarefa()` (as mesmas ações da ficha). Nada em `moverCard`, na RPC nem em `supabase/` muda. O tipo "Reunião" NÃO existe nos seeds (só "Visitar" e "Mandar mensagem"); o Supervisor pode criá-lo em Configurações (CRUD de listas já existe) — isto é pergunta aberta para o dono, não decisão.

**Primary recommendation:** Sem migration e sem dependência nova. Implementar em 3 blocos pequenos e independentes — (A) leitura + modelo do item "sem data" + selo, (B) definir data a partir da Agenda (reuso de `atualizarDataTarefa`, com zod acrescentado), (C) diálogo de sugestão no Kanban — cada bloco com teste, e levar tudo pela `staging` com conferência do Preview antes da `master`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Ler tarefas sem data (Lista/calendário) | API / Backend (Server Action → PostgREST) | Database (RLS) | Leitura roda no servidor com a sessão do usuário; RLS (`tarefas` + `clientes`) decide quem vê. [VERIFIED: codebase `app/actions/agenda2.ts`, `0002_clientes_and_funil.sql`] |
| Item "sem data" cai em "hoje", nunca atrasado | Browser / Client (funções puras em `lib/agenda2/itens.ts`) | API (define `data = hoje`) | O agrupamento por seção já é feito no navegador (`agruparAgenda2` em `Agenda2List`). |
| Selo do menu | Frontend Server (SSR) — `app/(app)/layout.tsx` | Database | Número calculado no servidor a cada página; falha vira 0. |
| Definir data de uma tarefa | API (`atualizarDataTarefa`) | Database (RLS UPDATE em `tarefas`) | Autorização só por RLS (policy "acesso a tarefas gated pelo cliente pai (update)"). |
| Sugestão ao mover etapa | Browser / Client (`KanbanBoard`) | API (`adicionarTarefa`) | Mover já é otimista no cliente; a sugestão é só UI depois do sucesso. A RPC não participa. |
| Criar tarefa pela sugestão | API (`adicionarTarefa`) | Database (RLS INSERT) | Mesma ação da ficha. |
| Tipo "Reunião" | Database (tabela `tipos_tarefa`, dados) | Browser (Configurações, CRUD do Supervisor) | Enum editável por permissão (CLAUDE.md); é dado, não código. |

## Standard Stack

### Core (tudo já no repositório — NENHUM pacote novo)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| next | 16.2.10 | Server Actions / layout SSR | Já fixado em CLAUDE.md [VERIFIED: package.json] |
| @supabase/ssr + supabase-js | ^0.12.3 / ^2.110.5 | Leitura sob RLS | Já usado em todas as queries [VERIFIED: package.json] |
| zod | ^4.4.3 | Validar entrada das Server Actions novas/endurecidas | Padrão do projeto (`z.uuid()` em `lib/validations/agenda2.ts`) [VERIFIED: codebase] |
| date-fns | ^4.4.0 | Formatar data local (`format`, `parseISO` fora de `lib/agenda2/itens.ts`) | Já usado [VERIFIED: package.json] |
| react-day-picker (via `components/ui/calendar`) + `components/ui/popover` | ^10.0.1 | Seletor de data já usado na ficha | Reuso do padrão de `ClienteDetailSheet` [VERIFIED: codebase] |
| vitest + @testing-library/react + jsdom | ^4.1.10 / ^16.3.2 / ^29.1.1 | Testes | Já configurados [VERIFIED: package.json, vitest.config.ts] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Leitura direta de `tarefas` | Recriar `agenda_do_vendedor()` (migration) | Vetado por D-04/CONTEXT (sem migration) e por P-01 de j1v; mexeria na Agenda antiga. |
| Nova RPC para "criar tarefa ao mover" | Reusar `adicionarTarefa` | Violaria D-05 (não tocar na função crítica) e a skill supabase-conventions (RLS primeiro). |

**Installation:** nenhuma — `npm install` não é necessário.

**Version verification:** versões lidas de `package.json` (não houve instalação). Nenhum pacote novo → sem custo de infraestrutura adicional (regra do CLAUDE.md).

## Package Legitimacy Audit

Esta fase NÃO instala pacotes externos. `slopcheck`/`package-legitimacy check` não se aplica.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (nenhum) | — | — | — | — | — | — |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### Fluxo de dados atual (j1v), ponta a ponta [VERIFIED: leitura dos arquivos]

```
[/agenda-2 page.tsx (Server Component)]
   - lê profiles.role, categorias/produtos ativos; (Supervisor) lista de membros
   - renderiza <Agenda2List isSupervisor .../>

<Agenda2List> (client)  --useEffect(reloadKey)-->  getAgenda2Action()  [Server Action]
                                                    ├─ getAgenda2()                     -> visitas manuais (agenda2_itens)
                                                    └─ getTarefasClienteAgenda2(now)    -> tarefas COM data (agenda2Tarefas.ts)
                                                       .not(data_conclusao is null) + .neq(cliente encerrado)
                                                       + .or(abertas>=limite90 | data>=ontem | concluida_em>=now-48h)
                                                    => mesclarAgenda2PorData(manuais, tarefas)   (intercala 2 listas ja ordenadas)
   |-- itensDaListaAgenda2()  (visivelNaListaAgenda2)
   |-- filtrarPorVendedor()   (so estreitamento local)
   |-- agruparAgenda2()       -> atrasado | hoje | proximos via bucketDoItem(item.data) (data local do navegador)
   '-- <Agenda2ItemRow> : tarefa -> selo "Tarefa do cliente" + tipo, "Abrir ficha", Concluir/Desmarcar
          Concluir/Desmarcar -> toggleTarefa(tarefaId, bool) [app/actions/tarefas.ts] -> reload
          Abrir ficha        -> <ClienteDetailSheet> (mesma ficha do funil) ; fechar -> reload

Calendario Dia/Semana/Mes: Agenda2Calendario -> getAgenda2PeriodoAction(inicio,fim) -> getTarefasClienteAgenda2Periodo (gte/lte) + manuais
Selo do menu: app/(app)/layout.tsx -> Promise.allSettled([getAgenda2PendentesCount(), getTarefasClientePendentesCount()]) ; falha = 0
```

### Fluxo alvo da fase

```
getTarefasClienteAgenda2(now):
   hoje = diaLocalSaoPaulo(now)
   [comData, semData] = Promise.all([ leituraComData(), leituraSemData() ])   <- semData: .is(data_conclusao,null).eq(concluida,false).neq(encerrado)
   return mesclarAgenda2PorData(comData.map(mapRow), semData.map(r => mapRow(r, hoje)))    // semData: data = hoje, tarefa.semData = true
        (rejeita se QUALQUER leitura falhar => getAgenda2Action devolve tarefasFalharam: true, aviso ja existente)

agruparAgenda2 / estaAtrasadoAgenda2 : item.tarefa?.semData  => "hoje" / nunca atrasado
Agenda2ItemRow: semData => etiqueta "Sem data — defina uma" (no lugar de dd/MM) + botao "Definir data" (popover+calendar -> atualizarDataTarefa)
Selo: count head com .or("data_conclusao.is.null,and(data_conclusao.gte.<limite90>,data_conclusao.lte.<hoje>)")  (mesma 1 consulta)

KanbanBoard: moverCard OK && origem !== destino  -> setSugestao({clienteId, nome, etapaLabel}) -> <SugerirTarefaDialog>
   [Salvar] -> adicionarTarefa(clienteId, tipoId, data) ; [Agora nao]/Esc -> nada criado
```

### Recommended Project Structure (apenas arquivos tocados/criados)
```
lib/agenda2/itens.ts                      # +semData em Agenda2TarefaInfo; +ROTULO_SEM_DATA; agruparAgenda2/estaAtrasadoAgenda2 respeitam semData; existeItemParecido ignora semData
lib/supabase/queries/agenda2Tarefas.ts    # +leitura sem data; mapRow(row, hoje?); selo com .or(...); periodo injeta sem-data se hoje in [inicio,fim]
app/actions/tarefas.ts                    # +zod (uuid / yyyy-MM-dd) em adicionarTarefa e atualizarDataTarefa (endurecimento, mesmo contrato)
components/agenda2/Agenda2ItemRow.tsx     # etiqueta "Sem data — defina uma" + "Definir data"
components/agenda2/Agenda2List.tsx        # handler onDefinirData (chama atualizarDataTarefa, recarrega)
components/agenda2/Agenda2Calendario*.tsx # repassa onDefinirData ao Dia/dialogo (opcional, ver OQ-5)
components/clientes/SugerirTarefaDialog.tsx  # NOVO: dialogo da sugestao
components/clientes/KanbanBoard.tsx       # abre o dialogo apos sucesso do moverCard nos 2 pontos
tests/agenda2/*, tests/clientes/*         # ver Validation Architecture
```

### Pattern 1: item "sem data" como `Agenda2Item` com `data = hoje` + flag (RECOMENDADO)
**What:** `mapRow(row, hoje)` aceita `data_conclusao: string | null`; se nulo, `data = hoje`, `atualizadoEm = concluida_em ?? hoje`, `tarefa.semData = true`.
**When to use:** sempre para tarefas abertas sem data.
**Por quê (impacto em cada peça):**
- Ordenação/mescla: `mesclarAgenda2PorData` compara texto `AAAA-MM-DD`; com `data = hoje` os itens sem data ficam no fim do dia de hoje (use `mesclarAgenda2PorData(comData, semData)` — no mesmo dia o primeiro argumento vem antes). Não precisa reordenar nada nem mexer em `ORDER BY`.
- Seções: `bucketDoItem(hoje)` = "hoje"; para não "envelhecer" se a tela ficar aberta após a meia-noite, `agruparAgenda2` e `estaAtrasadoAgenda2` ganham `item.tarefa?.semData ? "hoje" : bucketDoItem(...)` / `!semData && ...`.
- Corte de 90 dias: aplicado só na leitura COM data (inalterada); a leitura sem data não tem data para cortar. D-02 preservado.
- Outros dias: o item só existe com `data = hoje`; na visão Mês/Semana/Dia só entra se o período visível contém hoje. Navegando para outro mês, some (comportamento desejado).
- `visivelNaListaAgenda2`: aberto → sempre visível; sem mudança.
**Example:**
```typescript
// Source: padrão derivado de lib/supabase/queries/agenda2Tarefas.ts (mapRow) — a escrever
function mapRow(row: TarefaAgenda2Row, hoje?: string): Agenda2Item {
  const semData = row.data_conclusao === null
  const data = row.data_conclusao ?? hoje!          // semData so chega com `hoje`
  return {
    id: idDoItemDeTarefa(row.id),
    nomeCliente: nomeExibicaoCliente(row.clientes?.razao_social, row.clientes?.nome_fantasia),
    bairro: "",
    data,
    concluido: row.concluida,
    atualizadoEm: row.concluida_em ?? data,
    oQueFazer: null,
    oQueFoiFeito: null,
    responsavel: row.clientes?.responsavel ?? null,
    responsavelNome: row.clientes?.profiles ? `${row.clientes.profiles.nome} ${row.clientes.profiles.sobrenome}` : null,
    tarefa: { tarefaId: row.id, clienteId: row.cliente_id, tipoNome: row.tipos_tarefa?.nome ?? "Tarefa", ...(semData && { semData: true }) },
  }
}
```

### Pattern 2: leitura sem data (menor mudança segura)
**What:** NÃO mexer nas leituras com data (preserva D-02 e os testes de j1v). Acrescentar função `lerTarefasSemData()` em `agenda2Tarefas.ts`:
```typescript
// Source: molde de getTarefasClienteAgenda2 (mesmo arquivo) — a escrever
const rows = await buscarPaginado<TarefaAgenda2Row>(async (de, ate) => {
  const { data, error } = await supabase
    .from("tarefas")
    .select(SELECT_TAREFAS_AGENDA2)          // MESMO select: nenhuma coluna nova (LGPD)
    .is("data_conclusao", null)
    .eq("concluida", false)
    .neq("clientes.status_acompanhamento", "encerrado")
    .order("criado_em", { ascending: true })
    .order("id", { ascending: true })        // ordem estavel para a paginacao
    .range(de, ate)
  return { data: data as unknown as TarefaAgenda2Row[] | null, error }
})
```
Sem filtro de dono (RLS escopa: vendedor só os dele, Supervisor o time) — igual às outras duas leituras de lista.
`TarefaAgenda2Row.data_conclusao` passa a `string | null`.

Por que não "afrouxar" o `.not(...)` + `.or(...)` existente em uma consulta só: o `ORDER BY data_conclusao ASC` do Postgres põe NULL no FIM, mas o item sem data viraria `data = hoje` e ficaria fora de ordem na mescla; e o terceiro ramo do `or` (`concluida_em >= now-48h`) traria também tarefas concluídas sem data, que não queremos. Duas consultas pequenas em `Promise.all` são mais claras e cada uma é testável (egress ínfimo: só abertas sem data). [VERIFIED: raciocínio sobre o código; ordenação NULL do Postgres [ASSUMED: padrão do Postgres, PostgREST docs não detalham — `https://docs.postgrest.org/en/stable/references/api/tables_views.html` só cita `nullsfirst/nullslast`]]

### Pattern 3: selo do menu sem consulta extra
`getTarefasClientePendentesCount` hoje faz UMA consulta `head` com `.eq("concluida", false).not("data_conclusao","is",null).gte(...).lte(...).eq("clientes.responsavel", user.id).neq(...)`. Trocar `.not/.gte/.lte` por:
```typescript
.or(`data_conclusao.is.null,and(data_conclusao.gte.${limite},data_conclusao.lte.${hoje})`)
```
Continua UMA consulta por página, com o filtro de dono explícito (o selo continua só dos PRÓPRIOS clientes, também para Supervisor — divergência deliberada documentada em j1v). O operador `is` aceita `null` na gramática do PostgREST [CITED: docs.postgrest.org/en/stable/references/api/tables_views.html]; o aninhamento `and(...)` dentro de `or` já roda em produção na leitura da Lista [VERIFIED: agenda2Tarefas.ts linhas 98-100, publicada em 2026-12-14]; a combinação exata `is.null` + `and(...)` dentro de um `or` é [ASSUMED] até o Preview (ver Pitfall 7).

### Pattern 4: definir a data a partir da Agenda (D-01 "defina uma")
Já existe: a ficha (`ClienteDetailSheet`, linhas ~1480-1509) mostra "Definir data" (Popover + `Calendar`) para tarefa sem data e chama `atualizarDataTarefa(tarefaId, "yyyy-MM-dd")` (`app/actions/tarefas.ts`). Duas opções, ambas reusam a MESMA ação:
1. **Mínimo (zero código novo de escrita):** a linha sem data já terá "Abrir ficha" (o botão aparece para toda tarefa); fechar a ficha recarrega a Agenda (`handleFecharFicha`). Funciona, mas são cliques demais.
2. **Recomendado (alinhado ao valor central "mínimo de fricção"):** botão "Definir data" direto no cartão sem data = `Popover` + `Calendar` (mesmos componentes da ficha) → `atualizarDataTarefa` → `handleRecarregar()`; o item migra sozinho para o dia escolhido. Em `Agenda2List` um handler `handleDefinirData(item, date)` espelha `handleAlternarTarefa` (`salvandoId`, `erroAcao`, `try/catch`, mensagem fixa `MSG_SALVAR_FALHOU`).
- Nova Server Action NÃO é necessária. Endurecimento recomendado (mesmo contrato de retorno): validar com zod em `atualizarDataTarefa` (`z.uuid()` no id; data = `null` ou `AAAA-MM-DD` válida via `isValid(parseISO)`), e em `adicionarTarefa` (`clienteId`, `tipoTarefaId` uuid; data opcional igual) — hoje essas duas ações NÃO validam entrada [VERIFIED: tarefas.ts], e Server Action é endpoint público (padrão do projeto, ver `agenda2.ts`). Posse continua só por RLS (0 linhas → `nao_encontrada`).
- Observação: `atualizarDataTarefa(id, null)` na ficha permite voltar a "sem data" — o item reaparece em "hoje" por design.

### Pattern 5: sugestão ao mover etapa (D-05)
**Pontos de movimento (todos):** [VERIFIED: grep `moverCard(` em components/app → só 2 chamadas]
1. `handleDragEnd` (`KanbanBoard.tsx` ~linha 464-548) — `await moverCard(activeId, targetEtapa, novaPosicao)`; sucesso só mostra toast.
2. `handleMoverEtapaAdjacente` (~562-614; setas "Avançar/Voltar" do `ClienteCard`) — `await moverCard(clienteId, destino, novaPosicao)`.
Não há outro caminho: `marcarStatus` usa a RPC mas mantém a etapa atual (não move coluna); a ficha (`ClienteDetailSheet`) não move etapa.
**Onde plugar:** logo depois do `if (result.error) {... return}` de cada handler, quando `sourceEtapa !== targetEtapa` (no drag dentro da mesma coluna é só reordenação → sem sugestão; nas setas sempre muda). Estado novo `sugestao: { clienteId; nomeCliente; etapaLabel } | null` e `<SugerirTarefaDialog .../>` ao lado do `<ClienteDetailSheet>`. `moverCard`, a RPC e `supabase/` ficam INTOCADOS; falha do diálogo nunca desfaz o movimento (o `setGrouped` otimista já foi confirmado).
**O nome do cliente** vem de `moving` (já em memória, `nomeExibicaoCliente(...)`): nenhuma leitura nova.
**Criação:** `getTiposTarefa()` (Server Action existente, exige sessão, lê só `tipos_tarefa` ativos — catálogo, não dado pessoal) + `adicionarTarefa(clienteId, tipoId, data)`. Recomendado: data OBRIGATÓRIA no diálogo (a pergunta é "marcar uma tarefa com data?") — assim a sugestão nunca fabrica novas tarefas sem data; botões "Marcar tarefa" (desabilitado até tipo+data) e "Agora não"; Esc/clicar fora = "Agora não". Reusar o par Select + Popover/Calendar da ficha (copiar o padrão, não extrair refactor grande de `ClienteDetailSheet`, que é um arquivo enorme e crítico).

### Anti-Patterns to Avoid
- **Tocar em `mover_card_funil`/`moverCard`/migrations** (D-05). Guarda de escopo no gate (git diff vazio em `supabase/` e `app/actions/funil.ts`).
- **Permissão no frontend** (esconder botão ≠ segurança). Ownership só por RLS; `podeAlterar` é cosmético.
- **Copiar tarefa para outra tabela** ou criar "agenda de tarefas sem data". Só leitura de `tarefas`.
- **Mudar `bucketDoItem`** (autoridade única de dia; usada pela Agenda antiga). A exceção "semData" vive nas funções de `lib/agenda2/itens.ts`.
- **Usar `parseISO`/`new Date(<texto>)` em `lib/agenda2/itens.ts`**: guarda de fonte `tests/agenda2/itens.test.ts` ("fonte-sem-data-propria") proíbe (j1v teve de contornar). Para formatar data use o `Agenda2ItemRow` (que já importa `parseISO` do date-fns, fora do arquivo guardado).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Dia de hoje em São Paulo | Aritmética de fuso | `diaLocalSaoPaulo(now)` (`lib/aderencia/registroDiario.ts`, `Intl.DateTimeFormat` America/Sao_Paulo) | Vercel roda em UTC; às 22:30 BRT o UTC já virou o dia (bug histórico do projeto) [VERIFIED] |
| Paginação >1000 linhas | `.range` solto | `buscarPaginado` (`lib/supabase/queries/paginacao.ts`) com `order` estável por `id` | PostgREST corta em 1000 [VERIFIED] |
| Concluir/desmarcar tarefa | Nova ação | `toggleTarefa` | Histórico vem do gatilho `tarefas_before_update_historico` [VERIFIED 0002] |
| Definir data da tarefa | Nova ação | `atualizarDataTarefa` (+ zod) | Já RLS-gated [VERIFIED] |
| Criar tarefa pela sugestão | Nova RPC/ação | `adicionarTarefa` | Mesma do botão "+ Adicionar tarefa" da ficha |
| Escolher data | `<input type="date">` próprio | `components/ui/calendar` + `popover` | Padrão visual da ficha |
| Mesclar listas | Sort no cliente | `mesclarAgenda2PorData` | Preserva a ordem decidida pelo banco |
| Autorização | Checagem de papel no código | RLS | Regra do projeto |

**Key insight:** esta fase é quase só composição de peças que j1v já provou; o risco está nos detalhes de "hoje"/ordem/contagem e nos testes antigos que travam o comportamento atual de propósito.

## Runtime State Inventory

Não aplicável (não é rename/refactor/migration; nenhum dado armazenado muda de nome). Nenhuma migration; nenhum estado de serviço externo; nenhum segredo novo; nenhum artefato de build com nome antigo. Tarefas já existentes sem data passam a aparecer na Agenda automaticamente — efeito de dados, ver Pitfall 3.

## Common Pitfalls

### Pitfall 1: Dois lugares ainda dizem "sem data fica fora" (código e testes)
**What goes wrong:** Mudar só a leitura e esquecer o selo (ou vice-versa) → número do menu ≠ Lista.
**Why:** o `.not("data_conclusao","is",null)` aparece 3x em `agenda2Tarefas.ts` (linhas 106, 138, 187). As asserções `expect(chamadas("not")).toEqual([["data_conclusao","is",null]])` em `tests/agenda2/agenda2-tarefas-query.test.ts` (Lista: linha 126; calendário: 253; selo: 307) e `gte/lte` do selo (308-309) vão FALHAR de propósito para o selo e só devem mudar no selo; as da Lista/calendário (com data) não devem mudar.
**How to avoid:** teste "paridade": mesma regra de posse/estado/encerrado nas três leituras. Registrar no SUMMARY quais asserções antigas mudaram DE PROPÓSITO (precedente de j1v, item (f)).
**Warning signs:** selo diferente de "Hoje (n) + Atrasado (m)" no Preview para um vendedor.

### Pitfall 2: Dublê de módulo sem a função nova derruba os testes de ação
**What goes wrong:** `tests/agenda2/agenda2-actions.test.ts` e `tests/agenda2/app-layout-contagem.test.tsx` fazem `vi.mock` do módulo `agenda2Tarefas` listando só as exportações antigas. Se o plano exportar uma função nova e chamá-la de FORA do módulo, a exportação ausente vira erro/`undefined` e a leitura parece "falhar" (`tarefasFalharam: true`).
**How to avoid:** manter a leitura sem data DENTRO de `getTarefasClienteAgenda2` / `getTarefasClienteAgenda2Periodo` (não exportada) — assim os dublês existentes continuam válidos. Se exportar, acrescentar ao dublê com padrão `[]`.

### Pitfall 3: "Hoje" fica gigante no primeiro dia (inclusive para o Supervisor)
**What goes wrong:** todas as tarefas abertas sem data do histórico entram em "Hoje" de uma vez (j1v já subiu os atrasados de 172 para ~235). O Supervisor com "Todos os vendedores" vê as do time inteiro.
**How to avoid:** (a) dono roda o SQL agregado da seção LGPD para saber o tamanho ANTES; (b) a seção "Hoje" já tem contador `Hoje (n)`; (c) a etiqueta + "Definir data" fazem o item sair do dia com 1 clique; (d) combinar com o dono a faxina (como em j1v-(j)); (e) excluir clientes `perdido` — RESOLVED: D-06 (excluídos).
**Warning signs:** `Hoje (n)` com n de três dígitos no Preview.

### Pitfall 4: Tarefas de cliente PERDIDO e ganho
**What goes wrong:** a leitura atual exclui só `encerrado`. Cliente `perdido` some do Kanban (`kanban-sem-perdidos`) mas suas tarefas abertas continuam aparecendo na Agenda (já acontece para as com data) e agora também as sem data, "obrigando" a definir data de um cliente perdido. Cliente `ganho` mantém tarefas legítimas.
**How to avoid:** decisão do dono (OQ-2). Se for excluir, usar `.not("clientes.status_acompanhamento", "in", "(encerrado,perdido)")` em TODAS as leituras sem data E no selo (para continuar iguais), com teste de paridade. **RESOLVED → D-06:** excluir perdidos em TODAS as leituras da Agenda (com e sem data) e no selo — plano 34-01. Os exemplos de código deste documento que ainda mostram só "encerrado" ficam superados por D-06.

### Pitfall 5: Aviso de "visita parecida" enxerga itens sem data
`existeItemParecido` compara nome + data como texto; item sem data tem `data = hoje`, então o formulário "Adicionar visita" de hoje avisa "parecida" para um cliente que só tem tarefa sem data. **How to avoid:** `existeItemParecido` ignora `item.tarefa?.semData`. Teste puro novo em `tests/agenda2/itens-tarefas.test.ts`.

### Pitfall 6: Tela aberta atravessa a meia-noite
`data = hoje` é fixada no servidor na hora da leitura; se a tela ficar aberta, o item cairia em "Atrasado" na manhã seguinte. **How to avoid:** `agruparAgenda2`/`estaAtrasadoAgenda2` tratam `semData` como "hoje" independentemente de `data` (Pattern 1). Teste com `now` no dia seguinte.

### Pitfall 7: Sintaxe PostgREST só é provada no Preview
Mesmo risco residual (B1) de j1v: os testes são com dublê e provam o TEXTO do filtro, não a aceitação pelo PostgREST (`or=(data_conclusao.is.null,and(...))`, embutido `clientes!inner`). **How to avoid:** o aviso já existente "Tarefas do cliente não carregaram." é o sinal no Preview da staging (leitura da Lista); para o selo (falha vira 0 silenciosa) o checklist do Preview deve pedir conferir que o número do menu = "Hoje + Atrasado" para um vendedor com tarefas sem data. Confirmar antes que a Vercel Authentication do Preview esteja ligada (pendência W5 de j1v).

### Pitfall 8: Concluir uma tarefa sem data a faz sumir
A leitura sem data traz só ABERTAS. Ao clicar "Concluir" o item recarrega e desaparece (concluída sem data não é lida); "Desmarcar" fica só na ficha. Aceitável e evita encher "Hoje" de concluídas sem data. **Se o dono quiser desfazer na Agenda:** ler também concluídas sem data com `concluida_em` das últimas 24 h (dado para teste; ver OQ-6). Recomendação: manter só abertas.

### Pitfall 9: Diálogo de sugestão atrapalhando o Kanban
Abrir um `Dialog` modal logo após o drop com dnd-kit (`KeyboardSensor`) rouba o foco; toast de sucesso dura 4 s e continua. O movimento já está confirmado — nunca chamar `setGrouped(previous)` a partir do diálogo. Evitar abrir o diálogo quando o move falha ou quando `sourceEtapa === targetEtapa`. Duplo clique em "Marcar tarefa": desabilitar enquanto salva.

### Pitfall 10: Deploy/tipos (Vercel build)
`TarefaAgenda2Row.data_conclusao` passa a `string | null`; `mapRow` e todos os usos precisam passar `tsc --noEmit` e `eslint --max-warnings 0` (gate de j1v: tsc + eslint + `npm run build`). Novo campo `semData?: true` em `Agenda2TarefaInfo` é opcional → nenhum construtor existente quebra. Regra `react-hooks/set-state-in-effect` já tem exceções documentadas; não criar novos `useEffect` com `setState` síncrono sem o comentário de exceção.

## Code Examples

### agruparAgenda2 / estaAtrasadoAgenda2 com exceção `semData`
```typescript
// Source: lib/agenda2/itens.ts (a alterar) — sem parseISO/new Date(texto) neste arquivo
export function agruparAgenda2(itens: Agenda2Item[], now: Date = new Date()): Agenda2Agrupada {
  const agrupado: Agenda2Agrupada = { atrasado: [], hoje: [], proximos: [] }
  for (const item of itens) {
    const bucket = item.tarefa?.semData ? "hoje" : bucketDoItem(item.data, now)
    agrupado[bucket].push(item)
  }
  return agrupado
}
export function estaAtrasadoAgenda2(item: Agenda2Item, now: Date = new Date()): boolean {
  return !item.concluido && !item.tarefa?.semData && bucketDoItem(item.data, now) === "atrasado"
}
```

### Selo com `or` único
```typescript
// Source: lib/supabase/queries/agenda2Tarefas.ts (a alterar)
const { count, error } = await supabase
  .from("tarefas")
  .select("id, clientes!inner(responsavel, status_acompanhamento)", { count: "exact", head: true })
  .eq("concluida", false)
  .or(`data_conclusao.is.null,and(data_conclusao.gte.${limite},data_conclusao.lte.${hoje})`)
  .eq("clientes.responsavel", user.id)
  .neq("clientes.status_acompanhamento", "encerrado")
```

### Calendário: injetar sem-data só se o período contém hoje
```typescript
// Source: getTarefasClienteAgenda2Periodo (a alterar)
const hoje = diaLocalSaoPaulo(new Date())
const incluiHoje = inicio <= hoje && hoje <= fim            // comparacao de TEXTO AAAA-MM-DD
const semData = incluiHoje ? await lerTarefasSemData() : []
return mesclarAgenda2PorData(comData.map((r) => mapRow(r)), semData.map((r) => mapRow(r, hoje)))
```

### Diálogo de sugestão (esqueleto)
```tsx
// Source: padrão de ClienteDetailSheet (Select tipo + Popover/Calendar) — a escrever
<Dialog open={sugestao !== null} onOpenChange={(a) => { if (!a) setSugestao(null) }}>
  <DialogContent>
    <DialogHeader><DialogTitle>Quer marcar uma tarefa com data?</DialogTitle></DialogHeader>
    {/* texto curto com etapaLabel; Select de tipo (getTiposTarefa); Popover+Calendar de data */}
    <DialogFooter>
      <Button variant="ghost" onClick={() => setSugestao(null)}>Agora não</Button>
      <Button disabled={!tipoId || !data || salvando} onClick={salvar /* adicionarTarefa(clienteId, tipoId, format(data,"yyyy-MM-dd")) */}>Marcar tarefa</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `agenda_do_vendedor()` (RPC) ignorava tarefa sem data de propósito (migration 0014, "ponto levado ao dono") | Leitura direta de `tarefas` com item sem data como "hoje" | Fase 34 (D-01) | Decisão do dono reverte conscientemente a regra da Agenda antiga; a Agenda antiga NÃO muda |
| Agenda mostrava só tarefas com data (j1v) | Também sem data | esta fase | selo e Lista precisam concordar |

**Deprecated/outdated:** nada novo. `@supabase/auth-helpers-nextjs` etc. continuam proibidos (CLAUDE.md).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `or=(col.is.null,and(...))` é aceito pelo PostgREST da versão hospedada (gramática geral cita `is` com `null` e `or`/`and` aninhados, sem exemplo literal da combinação) | Pattern 3 / Pitfall 7 | Selo cai silenciosamente em 0 (a contagem que falha vale 0); mitigação: conferir no Preview |
| A2 | Postgres ordena NULL por último em ASC (padrão do Postgres) — só relevante se alguém juntar as duas leituras numa só | Pattern 2 | Baixo; a recomendação usa duas leituras e não depende disso |
| A3 | Supabase free tier não limita número de requisições da API (limita egress/armazenamento); logo +1 consulta pequena por abertura da Agenda é irrelevante | Pitfall 3/Cost | Médio-baixo; custo é egress de linhas, e abertas-sem-data são poucas — dono confere o volume com o SQL agregado |
| A4 | O Brasil não tem horário de verão hoje; não é preciso nenhuma conta de fuso nova (usamos `diaLocalSaoPaulo`) | Don't Hand-Roll | Nenhum (não dependemos disso) |
| A5 | Após `adicionarTarefa`/`atualizarDataTarefa`, `revalidatePath("/clientes")` + `("/agenda-2")` refresca o selo do layout na própria navegação; no pior caso o selo atualiza na próxima navegação | Pattern 4/5 | Baixo (selo defasado até navegar) |
| A6 | Na produção existe (ou não) um tipo "Reunião" criado pelo Supervisor em Configurações; só os seeds `Visitar`/`Mandar mensagem` são verificáveis no repositório | OQ-1 | Se não existir, vendedor não acha "Reunião" no diálogo; dono precisa criar em Configurações |

## Open Questions (RESOLVED: OQ-2..OQ-6 pelo dono em 2026-12-15 = D-06..D-09 no CONTEXT.md; OQ-1 e OQ-7 são passos manuais do dono antes da staging, checkpoint 34-06)

1. **OQ-1 — Tipo "Reunião" existe em produção?**
   - What we know: seeds de `0002` só têm "Visitar" e "Mandar mensagem" [VERIFIED]; nenhuma migration insere "Reunião" (o "Reunião por vídeo" de 0022 é outro catálogo, `motivos_conclusao_remota`). `tipos_tarefa` é CRUD do Supervisor (RLS só `is_supervisor()` escreve) e há tela em Configurações (`app/actions/listas.ts`).
   - What's unclear: se o Supervisor já criou "Reunião".
   - Recommendation: NÃO decidir no plano. Pedir ao dono: "Crie o tipo 'Reunião' em Configurações antes da conferência" (zero código, zero migration, D-04). Consulta só-leitura que ele pode rodar (sem dado pessoal): `select nome, ativo from tipos_tarefa order by nome;`. O diálogo deve deixar escolher QUALQUER tipo.
   - **RESOLVED (como passo do dono):** depende de acesso à produção; fica como passo explícito do dono no checkpoint 34-06 — criar "Reunião" em Configurações ANTES de conferir o Preview (sem migration, D-04). Os SUMMARY de 34-03, 34-05 e 34-06 repetem a nota.
2. **OQ-2 — Tarefas de clientes PERDIDOS entram como "sem data" em hoje?** Hoje só `encerrado` é excluído. Recomendação: perguntar ao dono; se excluir, aplicar igualmente a Lista, calendário e selo.
   - **RESOLVED → D-06 (dono, 2026-12-15):** NÃO entram — nem com data, nem sem data, nem no selo; ficam só na ficha. Plano 34-01 aplica `.not("clientes.status_acompanhamento", "in", "(encerrado,perdido)")` nas 4 consultas (Lista com data, sem data, calendário com data, selo), a partir de uma constante privada, com teste de paridade; valores conferidos no enum (`0002` + `0035`).
3. **OQ-3 — A sugestão aparece também quando o Supervisor move o cartão?** RLS permite (Supervisor edita todos). Mas a tarefa criada cai na Agenda do vendedor responsável. Recomendação: mostrar só se `callerRole === "vendedor"`?? — decisão do dono; o código suporta qualquer das duas (`showResponsavel` já distingue o papel dentro de `KanbanBoard`).
   - **RESOLVED → D-07 (dono, 2026-12-15):** o Supervisor TAMBÉM recebe a sugestão; a regra pura (34-03) não recebe papel e o Kanban (34-05) não o consulta.
4. **OQ-4 — Sugerir também ao mover para "1ª venda concluída"?** Nessa etapa abre o fluxo de ganho (`GanhoFrequenciaDialog` via ficha) e a Fase 33/D-03 trata visitas de ganhos fora da Agenda. Recomendação: suprimir a sugestão quando `destino === ETAPA_FINAL` e perguntar ao dono.
   - **RESOLVED → D-08 (dono, 2026-12-15):** NÃO sugerir ao entrar em "1ª venda concluída" (`SUGERIR_TAREFA_NA_ETAPA_FINAL = false`, citada como decisão do dono).
5. **OQ-5 — "Definir data" também nos cartões do calendário (Dia/diálogo do dia)?** Recomendação: sim no `Agenda2CalendarioDia`/diálogo (mesmo `Agenda2ItemRow`, handler repassado como `onAbrirFicha` já é), mas é opcional para o MVP da fase; mínimo = Lista.
   - **RESOLVED → D-09 (dono, 2026-12-15):** "Definir data" na Lista, na visão Dia e no diálogo do dia; não nas grades de Semana/Mês (plano 34-04).
6. **OQ-6 — Desmarcar uma tarefa sem data recém-concluída pela Agenda?** Hoje só pela ficha (Pitfall 8). Recomendação: manter assim.
   - **RESOLVED → D-09 (dono, 2026-12-15):** desfazer a conclusão de tarefa sem data só na ficha (plano 34-04).
7. **OQ-7 — Quantas tarefas abertas sem data existem hoje?** Dono pode rodar o SQL agregado da seção LGPD; decide se precisa de faxina antes de publicar.
   - **RESOLVED (como passo do dono):** depende de acesso à produção; o dono roda o SQL agregado ANTES de escolher `enviar-para-staging` no checkpoint 34-06; se o número for alto, o dono decide (nenhuma mitigação de código nesta fase).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | vitest/tsc/build | ✓ | v24.21.0 | — |
| npm / node_modules | testes | ✓ | (instalado; `package-lock.json`) | — |
| Vitest | testes | ✓ | ^4.1.10 | — |
| Playwright | e2e | ✓ configurado (`playwright.config.ts`, `tests/e2e/` só 2 specs de sessão/importação) | ^1.61.1 | e2e NÃO é necessário nesta fase |
| Supabase local (`supabase start`) | RLS real | ✗ não verificado/ não necessário | — | Testes com dublê + prova estática das migrations (padrão j1v) |
| Supabase real (projeto de testes via `.env.local`) | testes `rls-*.test.ts` ao vivo | ✓ existe infraestrutura (`tests/helpers/supabase-test-clients.ts`, contas `SEED_ACCOUNTS`) — USA O PROJETO REAL | — | Dono recusou contas temporárias (2026-10-09) e o gate de j1v proibiu ler o banco real; teste ao vivo só com aprovação explícita (ver Validation) |
| Vercel Preview da `staging` | conferência humana antes da `master` | ✓ (fluxo do CLAUDE.md) | — | — |

**Missing dependencies with no fallback:** nenhuma.
**Missing dependencies with fallback:** Supabase local → dublê + prova estática.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest ^4.1.10; jsdom para `*.test.tsx` (via `environmentMatchGlobs`), `node` para `*.test.ts`; `@testing-library/react` + `jest-dom` (`tests/setup.ts`) |
| Config file | `vitest.config.ts` (alias `@`, `fileParallelism: false`, exclui `tests/e2e/**`) |
| Quick run command | `npx vitest run tests/agenda2/itens-tarefas.test.ts tests/agenda2/agenda2-tarefas-query.test.ts` |
| Full (targeted) suite command | `npx vitest run tests/agenda2 tests/clientes/kanban-card-filtrado.test.tsx tests/clientes/cliente-card-setas-etapa.test.tsx tests/clientes/sugerir-tarefa-dialog.test.tsx` |
| Gate extra (precedente j1v) | `npx tsc --noEmit` ; `npx eslint --max-warnings 0 <arquivos tocados>` ; `npm run build` |

Observações [VERIFIED: SUMMARY j1v e vitest.config.ts]: `npm test` roda a suíte INTEIRA, que inclui ~49 arquivos pré-existentes que falam com o Supabase REAL e estão vermelhos/lentos — NÃO usar `npm test` como gate; usar a lista direcionada acima (j1v: 24 arquivos, 377 testes, ~283 s). Os arquivos `tests/agenda2/rls-agenda2*.test.ts` batem no projeto real: não rodar sem aprovação. Rodar um arquivo por vez com limite de tempo para evitar timeouts do shell.

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| D-01 | `mapRow` com `data_conclusao: null` → `data = hoje (SP)`, `tarefa.semData = true`, `atualizadoEm` coerente | unit (dublê) | `npx vitest run tests/agenda2/agenda2-tarefas-query.test.ts` | ✅ (casos novos) |
| D-01 | Leitura sem data: `.is("data_conclusao", null)`, `.eq("concluida", false)`, `.neq(encerrado)`, mesmo `SELECT_TAREFAS_AGENDA2`, sem filtro de dono, sem rpc, paginada | unit (dublê; o builder do teste precisa ganhar o método `is`) | idem | ✅ (estender dublê) |
| D-01 | Ordem/mescla: tarefas com data de hoje antes das sem data; sem data depois de ontem e antes de amanhã; tamanho = soma | unit puro | `npx vitest run tests/agenda2/itens-tarefas.test.ts` | ✅ (casos novos) |
| D-01 | `agruparAgenda2`: `semData` → "hoje" mesmo com `now` no dia seguinte; `estaAtrasadoAgenda2` = false | unit puro | `npx vitest run tests/agenda2/itens-tarefas.test.ts tests/agenda2/itens.test.ts` | ✅ |
| D-01 | `existeItemParecido` ignora `semData` | unit puro | `tests/agenda2/itens-tarefas.test.ts` | ✅ |
| D-01 | `Agenda2ItemRow`: mostra "Sem data — defina uma", não mostra `dd/MM`, não mostra o triângulo de atraso, mostra "Definir data" só com `podeAlterar` | render | `npx vitest run tests/agenda2/agenda2-item-row.test.tsx` | ✅ |
| D-01 | `Agenda2List`: item sem data aparece em "Hoje (n)"; "Definir data" chama `atualizarDataTarefa(id, "AAAA-MM-DD")` e recarrega; erro vira `MSG_SALVAR_FALHOU` | render | `npx vitest run tests/agenda2/agenda2-list.test.tsx` | ✅ |
| D-01 (falha) | leitura sem data rejeita → `getAgenda2Action` devolve visitas manuais + `tarefasFalharam: true` | unit | `npx vitest run tests/agenda2/agenda2-actions.test.ts` | ✅ |
| D-01 (calendário) | período que contém hoje inclui sem data; período que não contém hoje NÃO inclui | unit (dublê) | `tests/agenda2/agenda2-tarefas-query.test.ts` | ✅ |
| D-02 | `LIMITE_DIAS_TAREFAS_ATRASADAS === 90`; leitura COM data inalterada (`and(concluida.eq.false,data_conclusao.gte.<limite>)`); sem data NÃO usa o limite | unit | `tests/agenda2/agenda2-tarefas-query.test.ts`, `tests/agenda2/limites-sincronizados.test.ts` | ✅ (já cobre o limite; acrescentar o caso) |
| D-03 | Escopo: nenhuma alteração em `supabase/`, `components/agenda`, `lib/agenda`, `app/(app)/agenda`, `app/actions/agenda.ts` | guarda de escopo no gate (`git diff --stat <base> -- <caminhos>`) | comando de gate | ❌ Wave 0 (passo do plano) |
| D-04 | Nenhuma migration/coluna nova: `git diff --stat -- supabase/` vazio; `tarefas-agenda-esquema.test.ts` segue verde | gate + unit estático | `npx vitest run tests/agenda2/tarefas-agenda-esquema.test.ts` | ✅ |
| D-05 | Após `moverCard` com sucesso (drag e setas) e `origem !== destino`, o diálogo abre; nenhuma `adicionarTarefa` é chamada até o clique em "Marcar tarefa" | render (mock de `@/app/actions/funil` e `@/app/actions/tarefas`) | `npx vitest run tests/clientes/sugerir-tarefa-dialog.test.tsx` | ❌ Wave 0 |
| D-05 | `moverCard` com erro → NENHUM diálogo; reordenar na mesma coluna → nenhum diálogo; "Agora não"/Esc → nada criado e cartão continua na coluna nova | render | idem | ❌ Wave 0 |
| D-05 | "Marcar tarefa" desabilitado sem tipo ou sem data; clique chama `adicionarTarefa(clienteId, tipoId, "AAAA-MM-DD")` uma vez | render | idem | ❌ Wave 0 |
| D-05 | `app/actions/funil.ts` e `moverCard` inalterados (guarda de escopo) + teste existente `tests/clientes/cliente-card-setas-etapa.test.tsx` verde | gate + render | `npx vitest run tests/clientes/cliente-card-setas-etapa.test.tsx` | ✅ |
| D-BADGE | Contagem: `.or` com `data_conclusao.is.null` + `and(gte limite, lte hoje)`, mantém `eq concluida=false`, `eq clientes.responsavel`, `neq encerrado`, head count, um único `from`; sem usuário → 0 sem consulta; erro rejeita; layout soma e tolera falha | unit + render | `npx vitest run tests/agenda2/agenda2-tarefas-query.test.ts tests/agenda2/app-layout-contagem.test.tsx` | ✅ (mudar as 3 asserções do selo DE PROPÓSITO) |
| Zod | `atualizarDataTarefa`/`adicionarTarefa` recusam id não-uuid e data inválida SEM tocar no banco; contrato de retorno igual | unit (dublê) | `npx vitest run tests/agenda2/tarefas-revalida-agenda.test.ts` (+ novo arquivo de validação) | ✅/❌ |
| Privacidade | `SELECT_TAREFAS_AGENDA2` continua sem `cnpj/telefone/email/contato/criado_em`; nenhum `console.*` com dados nos arquivos tocados | unit estático | `tests/agenda2/agenda2-tarefas-query.test.ts` | ✅ |
| Isolamento (RLS) | vendedor A não lê tarefa sem data do vendedor B; Supervisor lê; vendedor B não consegue `update` de data da tarefa de A | **estático obrigatório** + ao vivo OPCIONAL | estático: estender `tarefas-agenda-esquema.test.ts` (policies "acesso a tarefas gated pelo cliente pai" existem e não foram dropadas/recriadas depois de 0002). Ao vivo: novo `tests/agenda2/rls-tarefas-sem-data.test.ts` no molde de `tests/clientes/rls-visitas.test.ts` (`signInAs` + `serviceClient` só para semear/limpar) | estático ✅ estender; ao vivo ❌ **só com aprovação do dono** (usa o projeto real; contas seed; dados `Teste ...` apagados no `afterEach`) |

### Sampling Rate
- **Per task commit:** `npx vitest run <arquivos do bloco tocado>` (≤ 30 s por arquivo na maior parte; os de tela são mais lentos).
- **Per wave merge:** a lista direcionada acima + `npx tsc --noEmit`.
- **Phase gate:** lista direcionada verde, `tsc` limpo, `eslint --max-warnings 0` nos arquivos tocados, `npm run build` ok, guarda de escopo (`supabase/`, `app/actions/funil.ts`, Agenda antiga sem diff), depois push para `staging`, conferência do Preview, só então `master`.

### Wave 0 Gaps
- [ ] `tests/clientes/sugerir-tarefa-dialog.test.tsx` — D-05 (cobre os 4 comportamentos acima; mocks de `@/app/actions/funil`, `@/app/actions/tarefas`, `@/components/clientes/ClienteDetailSheet`, `@/lib/supabase/client` como em `kanban-card-filtrado.test.tsx`; dados 100% inventados)
- [ ] Estender o construtor encadeável de `tests/agenda2/agenda2-tarefas-query.test.ts` com o método `is` (hoje só registra `not, neq, or, gte, lte, eq, order`)
- [ ] Teste de validação zod das duas ações de tarefa (novo arquivo ou estender `tarefas-revalida-agenda.test.ts`)
- [ ] Passo de gate "guarda de escopo" (sem teste; comando `git diff --stat`)
- [ ] Decisão do dono sobre teste de RLS AO VIVO (OQ de privacidade P-3); sem ela, a prova de isolamento é estática + dublê (como j1v)
- Framework install: nenhum (já instalado).

## Security Domain

`security_enforcement: true`, `security_asvs_level: 1`, `security_block_on: high` (`.planning/config.json`).

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (nenhuma mudança) | Supabase Auth já existente; as ações novas/alteradas começam por sessão (`getUser`) quando já fazem isso |
| V3 Session Management | no | `@supabase/ssr` existente |
| V4 Access Control | **yes** | RLS em `tarefas`/`clientes` (policies "acesso a tarefas gated pelo cliente pai" e "vendedor ve os proprios clientes, supervisor ve todos"); nenhuma policy nova; nenhuma checagem de papel no frontend como fronteira |
| V5 Input Validation | **yes** | zod nas Server Actions de tarefa (hoje sem validação: `adicionarTarefa`, `atualizarDataTarefa`) |
| V6 Cryptography | no | — |
| V8 Data Protection / V7 Logging | yes (LGPD) | sem dado pessoal em URL/log/erro; mensagens fixas |

### Known Threat Patterns for Next.js Server Actions + Supabase RLS

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| IDOR: vendedor chama `atualizarDataTarefa`/`adicionarTarefa` com id de tarefa/cliente alheio | Tampering / Elevation | RLS (`using`/`with check` com EXISTS no cliente pai) → 0 linhas → `nao_encontrada`/`generic`, nunca "proibido" distinto [VERIFIED 0002 + tarefas.ts] |
| Server Action é endpoint público: entrada malformada | Tampering | zod (`z.uuid()`, data `AAAA-MM-DD` válida) antes de qualquer ida ao banco |
| Vazamento de linhas de outros vendedores por nova leitura | Information Disclosure | MESMO select e MESMAS tabelas; sem filtro de dono na lista (RLS escopa); teste que prova isolamento (ver Validation) |
| Contagem do selo do Supervisor virar total do time | Information Disclosure (menor) | filtro explícito `clientes.responsavel = user.id` mantido |
| Mensagem de erro crua do banco na tela | Information Disclosure | mensagens fixas (padrão `MSG_SALVAR_FALHOU`) |
| XSS por nome de cliente/tipo | Tampering | render como texto React (já é assim); nunca `dangerouslySetInnerHTML` |
| Dupla criação por duplo clique | Tampering (integridade) | botão desabilitado enquanto salva |

## Privacy by Design / LGPD

> Alerta organizacional: esta fase processa dados pessoais (nome/telefone/e-mail de contatos dos clientes PJ e nome/sobrenome de vendedores). Segue a análise exigida; a decisão final sobre o escopo, à luz da LGPD (Lei 13.709/2018), é do dono (controlador). Nada abaixo consultou dados de produção.

**(i) Dados pessoais lidos hoje x depois**

| Superfície | Hoje (j1v, em produção) | Depois da fase 34 |
|-----------|-------------------------|-------------------|
| Itens da Agenda (Lista/calendário) via `SELECT_TAREFAS_AGENDA2` | razão social e Nome Fantasia (empresa), `responsavel` (uuid), nome+sobrenome do vendedor (`profiles`), tipo/data/estado da tarefa | **IGUAL** (mesmo select para as com e sem data). Nenhuma coluna nova. Não lê CNPJ, telefone, e-mail nem contato |
| Selo do menu | só um NÚMERO (`count` com `head: true`) | **IGUAL** (um número) |
| Diálogo de sugestão | — (não existe) | nome de exibição do cliente que JÁ está em memória no Kanban (sem nova leitura) + catálogo `tipos_tarefa` (não é dado pessoal); grava só `cliente_id`, `tipo_tarefa_id`, `data_conclusao` |
| "Abrir ficha" (existente) | `ClienteDetailSheet` carrega a ficha completa (contato, telefone, e-mail) sob RLS | **IGUAL** (nada novo) |
| Página `/agenda-2` | Supervisor: lista de membros (id, nome, sobrenome) | **IGUAL** |

**(ii) Minimização**
- Reusar `SELECT_TAREFAS_AGENDA2` literalmente (o teste existente já proíbe `cnpj/telefone/email/contato/criado_em`); a leitura sem data NÃO pode acrescentar coluna. `criado_em` é usado só em `order`, não no select.
- Nada copiado/duplicado: sem tabela nova, sem coluna nova, sem cache persistente; item sem data é apenas uma projeção em memória (`data = hoje`).
- Sem dado pessoal em URL, query string, `console.*`, erros, analytics ou no selo (número). O diálogo não coloca nome na URL nem em log; mensagens de erro fixas.
- A zod nova NÃO deve ecoar o valor inválido na mensagem de erro devolvida à tela.
- Nenhum campo de texto livre novo (o diálogo só tem tipo e data) → não abre canal para o vendedor digitar CPF/telefone em campo de nota.

**(iii) Acesso continua por RLS**
- Vendedor vê/altera só tarefas dos próprios clientes; Supervisor vê/altera todas — policies de `0002_clientes_and_funil.sql` (select/insert/update/delete de `tarefas` via EXISTS em `clientes` com `responsavel = auth.uid() OR is_supervisor()`) e `clientes` (select/update por dono ou supervisor; delete refeito em 0050, não afeta leitura) [VERIFIED]. `is_supervisor()` foi redefinida em 0008 (desativação de membro) — sem efeito em quem vê o quê além de inativos [VERIFIED nome da função; corpo de 0008 não relido].
- Nenhuma leitura nova usa RPC `security definer` nem `service_role`; nada que contorne RLS.
- **Risco de vazamento a evitar:** adicionar filtro "por dono" no cliente ou usar uma função `security definer` para "facilitar" a leitura sem data — proibido. Também não "somar" ao selo sem o filtro `clientes.responsavel`.
- **Testes que PROVAM isolamento** (propostos): (a) estático — policies de `tarefas`/`clientes` presentes e nenhuma migration posterior as altera (estender `tarefas-agenda-esquema.test.ts`); (b) dublê — a leitura sem data não chama `.eq` de dono nem `rpc`, e o select não ganha colunas; (c) **ao vivo, só com aprovação explícita do dono**: `tests/agenda2/rls-tarefas-sem-data.test.ts`, vendedor A cria cliente+tarefa sem data (via `serviceClient` só para semear), vendedor B `select` → 0 linhas, B `update data_conclusao` → 0 linhas, Supervisor → 1 linha; limpeza no `afterEach` com dados `Teste ...` inventados. Atenção: o projeto de testes é o MESMO banco real (j1v registrou "staging usa dados reais") — por isso a opção (c) é decisão do dono.

**(iv) "Por padrão"**
- A sugestão NÃO cria nada sem clique em "Marcar tarefa"; "Agora não"/Esc/clicar fora dispensam e nada é gravado; o movimento nunca é bloqueado nem desfeito pela sugestão. Recomendado: data obrigatória no diálogo (não fabricar tarefa sem data automaticamente).
- Item sem data só EXIBE tarefa que o próprio vendedor/Supervisor já registrou; não gera nova informação pessoal.

**(v) Riscos de privacidade / perguntas para o dono avaliar**
1. Supervisor em "Hoje" passa a ver (com nome do vendedor) as tarefas sem data do time inteiro — já é o comportamento de j1v para as com data; confirmar que é desejado.
2. "Abrir ficha" a partir da Agenda expõe contato/telefone/e-mail do cliente na tela; é a mesma ficha do funil, sem ampliação. Reforço de j1v: não tirar foto/compartilhar a tela fora da empresa; Preview da staging usa dados reais → confirmar Vercel Authentication ligada antes de abrir o link (pendência W5).
3. Teste ao vivo de RLS (item iii-c) escreve dados de teste no banco real; precisa de aprovação.
4. Tarefas de clientes perdidos aparecendo como obrigação (OQ-2) = tratamento além da finalidade? Avaliar. **RESOLVED → D-06:** o dono decidiu tirá-las da Agenda e do selo (ficam só na ficha).
5. Retenção: tarefas sem data antigas ficam indefinidamente; a faxina (e o botão de limpar em massa, adiado) ajuda na minimização.
6. SQL agregado só-leitura que o DONO pode rodar no SQL Editor (sem nomes/telefones/razão social):
```sql
-- Quantas tarefas abertas sem data existem, por situação do cliente (nenhum dado pessoal)
select c.status_acompanhamento, count(*) as abertas_sem_data,
       count(distinct c.responsavel) as vendedores_afetados
from tarefas t
join clientes c on c.id = t.cliente_id
where t.concluida = false and t.data_conclusao is null
group by c.status_acompanhamento
order by c.status_acompanhamento;

-- Tipos de tarefa cadastrados (para a pergunta sobre "Reunião")
select nome, ativo from tipos_tarefa order by nome;
```

## Sources

### Primary (HIGH confidence) — código lido nesta sessão
- `.planning/phases/34-.../34-CONTEXT.md`, `34-DISCUSSION-LOG.md`, `.planning/quick/261103-j1v-.../261103-j1v-SUMMARY.md`
- `lib/supabase/queries/agenda2Tarefas.ts`, `lib/agenda2/itens.ts`, `lib/agenda/itens.ts` (`bucketDoItem`), `lib/aderencia/registroDiario.ts` (`diaLocalSaoPaulo`), `lib/supabase/queries/paginacao.ts`
- `app/actions/tarefas.ts`, `app/actions/agenda2.ts`, `app/actions/funil.ts` (`moverCard`), `app/(app)/layout.tsx`, `app/(app)/agenda-2/page.tsx`
- `components/agenda2/Agenda2List.tsx`, `Agenda2ItemRow.tsx`, `Agenda2Calendario.tsx`; `components/clientes/KanbanBoard.tsx`, `ClienteDetailSheet.tsx` (seção Tarefas)
- `supabase/migrations/0002_clientes_and_funil.sql` (tabela, RLS, gatilho, seeds `tipos_tarefa`), `0014` (sem data fora do feed antigo), `0022`, `0050`
- `tests/agenda2/agenda2-tarefas-query.test.ts`, `app-layout-contagem.test.tsx`, `tarefas-revalida-agenda.test.ts`, `tests/clientes/kanban-card-filtrado.test.tsx`, `tests/clientes/rls-visitas.test.ts`, `tests/helpers/supabase-test-clients.ts`, `vitest.config.ts`, `playwright.config.ts`, `package.json`, `.planning/config.json`
- Skill `.claude/skills/Supabase-conventions/SKILL.md`

### Secondary (MEDIUM confidence)
- PostgREST docs (https://docs.postgrest.org/en/stable/references/api/tables_views.html): operador `is` aceita `null`; `or=(...)`/`and(...)` aninhados; `nullsfirst/nullslast`.

### Tertiary (LOW confidence)
- Comportamento exato da combinação `or=(col.is.null,and(...))` e limites do free tier da API: [ASSUMED], conferir no Preview/pricing.

## Project Constraints (from CLAUDE.md)

- Stack fixa: Next.js + Supabase; sem backend Node separado; Edge Function só se RLS/RPC não resolver (aqui: não é necessária).
- Autorização só por Supabase Auth + RLS; nada de permissão "feita à mão" no frontend.
- Toda mudança de schema = migration nova versionada, nunca editar migration aplicada — **esta fase não tem migration**.
- TypeScript estrito; sem `any` sem justificativa em comentário (o cast `as unknown as TarefaAgenda2Row[]` já existe com o padrão do projeto).
- Pelo menos um teste automatizado por funcionalidade; não marcar tarefa concluída sem testes passando.
- Não introduzir dependência/serviço novo sem explicar custo (nenhum previsto; custo zero).
- Deploy: empurrar para `staging`, validar o Preview (confirmar Vercel Authentication ligada), só depois `master`; NUNCA push direto em `master`.
- Dono não é técnico: explicar decisões em 1-2 frases, plano em linguagem simples antes de mudanças grandes; aprovação humana explícita em Discuss/Plan antes de Execute.
- Commits pequenos, um por tarefa; linha `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Fluxo GSD obrigatório (`/gsd-execute-phase` para trabalho planejado).
- Prosa dos documentos em português; testes com dados 100% inventados (LGPD).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — nenhuma dependência nova; tudo lido do repositório.
- Architecture: HIGH — fluxo atual lido ponta a ponta; recomendação reusa as mesmas peças.
- Pitfalls: HIGH para os derivados do código/testes; MEDIUM para a sintaxe PostgREST do selo.
- Privacy: MEDIUM-HIGH — baseado em select/policies lidos; não houve consulta a dados reais.

**Research date:** 2026-12-15
**Valid until:** ~2027-01-14 (estável; revalidar se `agenda2Tarefas.ts`, `KanbanBoard.tsx` ou as policies de `tarefas` mudarem antes da execução)
