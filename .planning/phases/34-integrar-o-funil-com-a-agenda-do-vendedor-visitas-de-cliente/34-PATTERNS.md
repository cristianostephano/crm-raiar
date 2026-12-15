# Phase 34: Integrar o funil com a Agenda do vendedor - Pattern Map

**Mapped:** 2026-12-15
**Files analyzed:** 11 (1 novo de produção, 6 modificados de produção, 4 de teste)
**Analogs found:** 11 / 11 (todos têm analog no próprio arquivo modificado ou em irmão direto)

Todos os dados nos excertos abaixo são inventados ou código-fonte; nenhum dado real de cliente/vendedor. Fase sem migration (D-04): `supabase/`, `app/actions/funil.ts` e Agenda antiga ficam sem diff.

> Alerta LGPD (diretriz organizacional): a fase lê nome de cliente PJ e nome de vendedor. Manter `SELECT_TAREFAS_AGENDA2` literal (sem colunas novas), sem filtro de dono nas listas (RLS escopa), sem `console.*` com dados, mensagens de erro fixas e sem eco do valor inválido no zod. O diálogo de sugestão é "privacidade por padrão": só cria com clique explícito, data obrigatória, sem campo de texto livre.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `lib/agenda2/itens.ts` (mod) | utility (funções puras) | transform | ele mesmo (`agruparAgenda2`, `estaAtrasadoAgenda2`, `existeItemParecido`) | exact |
| `lib/supabase/queries/agenda2Tarefas.ts` (mod) | service (query) | CRUD (read) paginado | ele mesmo (`getTarefasClienteAgenda2`) | exact |
| `app/actions/tarefas.ts` (mod, zod) | controller (Server Action) | request-response | `lib/validations/agenda2.ts` + `app/actions/agenda2.ts` (padrão zod em ação) | role-match |
| `components/agenda2/Agenda2ItemRow.tsx` (mod) | component | request-response | ele mesmo (variante tarefa) + Popover/Calendar de `ClienteDetailSheet.tsx` 1480-1509 | exact |
| `components/agenda2/Agenda2List.tsx` (mod) | component | request-response | `handleAlternarTarefa` (linhas 249-265) | exact |
| `components/agenda2/Agenda2Calendario*.tsx` (mod, opcional OQ-5) | component | request-response | repasse de `onAbrirFicha` já existente | role-match |
| `components/clientes/SugerirTarefaDialog.tsx` (NOVO) | component | request-response | `components/agenda2/Agenda2ConcluirDialog.tsx` + bloco "Adicionar tarefa" de `ClienteDetailSheet.tsx` 1535-1596 | role-match (composição de dois) |
| `components/clientes/KanbanBoard.tsx` (mod) | component | request-response | handlers `handleDragEnd` / `handleMoverEtapaAdjacente` | exact |
| `tests/agenda2/agenda2-tarefas-query.test.ts` (mod) | test | request-response (dublê) | ele mesmo | exact |
| `tests/clientes/sugerir-tarefa-dialog.test.tsx` (NOVO) | test | request-response | `tests/clientes/kanban-card-filtrado.test.tsx` | exact |
| `tests/agenda2/itens-tarefas.test.ts`, `agenda2-item-row.test.tsx`, `agenda2-list.test.tsx`, `app-layout-contagem.test.tsx` (mod) | test | transform/render | eles mesmos | exact |

## Pattern Assignments

### `lib/agenda2/itens.ts` (utility, transform)

**Analog:** o próprio arquivo.

**Tipo a estender** (linhas 66-73). Acrescentar campo opcional (nenhum construtor existente quebra):
```typescript
export type Agenda2TarefaInfo = {
  tarefaId: string
  clienteId: string
  tipoNome: string
  // NOVO: semData?: true
}
```

**Agrupamento a alterar** (linhas 162-173): trocar `bucketDoItem(item.data, now)` por `item.tarefa?.semData ? "hoje" : bucketDoItem(item.data, now)`.
```typescript
for (const item of itens) {
  agrupado[bucketDoItem(item.data, now)].push(item)
}
```

**Atraso a alterar** (linhas 280-285): acrescentar `!item.tarefa?.semData &&`.
```typescript
return !item.concluido && bucketDoItem(item.data, now) === "atrasado"
```

**`existeItemParecido`** (linhas 249-263): dentro do `.some`, retornar `false` se `item.tarefa?.semData` (Pitfall 5).

**Restrição:** neste arquivo NÃO usar `parseISO`/`new Date(<texto>)` (guarda de fonte em `tests/agenda2/itens.test.ts`). Já se usa `parse(hoje, "yyyy-MM-dd", new Date())` (linha 120). Constante `ROTULO_SEM_DATA = "Sem data — defina uma"` pode ficar aqui (junto de `ROTULO_TAREFA_DO_CLIENTE`, confirmar onde está definido).

**Não mexer:** `LIMITE_DIAS_TAREFAS_ATRASADAS = 90` (linha 64), `limiteInferiorTarefasAbertas`, `bucketDoItem`, `mesclarAgenda2PorData` (usar `mesclarAgenda2PorData(comData, semData)`: no mesmo dia o primeiro argumento vem antes, linha 140).

---

### `lib/supabase/queries/agenda2Tarefas.ts` (service, CRUD read paginado)

**Analog:** o próprio arquivo, `getTarefasClienteAgenda2` (linhas 89-122).

**Imports** (linhas 1-12) já têm tudo (`diaLocalSaoPaulo`, `buscarPaginado`, `mapRow` deps); nenhum import novo além, se preciso, de `mesclarAgenda2PorData` de `@/lib/agenda2/itens`.

**Tipo da linha:** `data_conclusao: string` (linha 52) passa a `string | null`.

**mapRow** (linhas 65-87): aceitar `hoje?: string`; `data = row.data_conclusao ?? hoje`, `atualizadoEm = row.concluida_em ?? data`, e no objeto `tarefa` acrescentar `...(semData && { semData: true as const })`. Ver o esqueleto completo em 34-RESEARCH.md Pattern 1.

**Molde da nova leitura sem data** (copiar de linhas 102-122, trocar filtros; MESMO `SELECT_TAREFAS_AGENDA2`, sem filtro de dono, sem rpc):
```typescript
const rows = await buscarPaginado<TarefaAgenda2Row>(async (inicio, fim) => {
  const { data, error } = await supabase
    .from("tarefas")
    .select(SELECT_TAREFAS_AGENDA2)
    .is("data_conclusao", null)
    .eq("concluida", false)
    .neq("clientes.status_acompanhamento", "encerrado")
    .order("criado_em", { ascending: true })
    .order("id", { ascending: true })
    .range(inicio, fim)
  return { data: data as unknown as TarefaAgenda2Row[] | null, error }
})
if (rows === null) {
  throw new Error("Falha ao carregar as tarefas sem data da Agenda: leitura paginada incompleta")
}
```
Manter a função privada (não exportada) e chamada de dentro de `getTarefasClienteAgenda2` e `getTarefasClienteAgenda2Periodo` (Pitfall 2: dublês `vi.mock` de `agenda2Tarefas` em `agenda2-actions.test.ts` e `app-layout-contagem.test.tsx` só listam as exportações antigas). Combinar com `Promise.all`; rejeitar se qualquer leitura falhar (o `getAgenda2Action` já devolve `tarefasFalharam: true`).

**Calendário** (linhas 128-157): injetar sem-data só se `inicio <= hoje && hoje <= fim` (comparação de texto), exemplo em RESEARCH "Calendário: injetar sem-data".

**Selo** (linhas 167-198): substituir as 3 linhas `.not/.gte/.lte` (187-189) por um único `.or`, mantendo `.eq("concluida", false)`, `.eq("clientes.responsavel", user.id)` e `.neq(...)`:
```typescript
.or(`data_conclusao.is.null,and(data_conclusao.gte.${limite},data_conclusao.lte.${hoje})`)
```
Erro mantém `throw new Error(...)` (linhas 193-195), sem dado pessoal.

**Atenção (Pitfall 1):** as linhas 106 e 138 (`.not("data_conclusao","is",null)`) das leituras COM data NÃO mudam; só o selo muda.

---

### `app/actions/tarefas.ts` (controller, request-response) — endurecimento zod

**Analog para a estrutura da ação:** o próprio arquivo (linhas 26-51 `adicionarTarefa`, 93-117 `atualizarDataTarefa`). Contrato de retorno `TarefaResult` não muda.

**Analog para o zod:** `lib/validations/agenda2.ts` linhas 94-112 e 198:
```typescript
const FORMATO_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/
function ehDataValida(valor: string): boolean {
  if (!FORMATO_DATA_ISO.test(valor)) return false
  const data = parseISO(valor)
  if (!isValid(data)) return false
  return format(data, "yyyy-MM-dd") === valor
}
export const agenda2ItemIdSchema = z.uuid()
```
`ehDataValida` é privada ali; exportá-la (ou copiar para `lib/validations/tarefa.ts` novo, puro, sem `next/*`). Validar ANTES de `createClient()`/ida ao banco; em falha retornar `{ error: { code: "generic" } }` sem ecoar o valor. `revalidatePath("/clientes")` + `revalidatePath("/agenda-2")` permanecem (linhas 47-49, 113-115). Verificar também `app/actions/agenda2.ts` para o padrão exato de `safeParse` na ação (não relido nesta passada).

---

### `components/agenda2/Agenda2ItemRow.tsx` (component)

**Analog:** o próprio arquivo, variante tarefa.

**Data formatada** (linhas 96-101) — `format(parseISO(item.data), "dd/MM")` fica nesta camada (parseISO permitido aqui). Para `semData`, não mostrar `dd/MM` nem o triângulo (`mostraAtraso` já é false se `atrasado` vier false de `estaAtrasadoAgenda2`).

**Linha da data a alterar** (linhas 149-163):
```tsx
<div className="flex items-center gap-2">
  <p className="text-sm text-muted-foreground">{dataFormatada}</p>
  {mostraAtraso ? ( ... <TriangleAlert .../> ... ) : null}
</div>
```
Trocar `{dataFormatada}` por `item.tarefa?.semData ? <Badge variant="outline" data-slot="agenda2-sem-data">…ROTULO_SEM_DATA</Badge> : dataFormatada`.

**Botão "Definir data"** (só com `podeAlterar`), dentro do bloco de ações da tarefa (linhas 191-232), copiar o par Popover+Calendar de `ClienteDetailSheet.tsx` linhas 1480-1509:
```tsx
<Popover>
  <PopoverTrigger className="shrink-0 text-sm underline-offset-2 hover:underline">
    Definir data
  </PopoverTrigger>
  <PopoverContent className="w-auto p-0">
    <Calendar mode="single" selected={undefined} onSelect={(date) => onDefinirData?.(date)} />
  </PopoverContent>
</Popover>
```
Nova prop opcional `onDefinirData?: (date: Date | undefined) => void` (mesmo estilo de `onAbrirFicha?`, linha 88). Imports: `Popover*` de `@/components/ui/popover`, `Calendar` de `@/components/ui/calendar`. Desabilitar com `salvando`.

---

### `components/agenda2/Agenda2List.tsx` (component)

**Analog:** `handleAlternarTarefa` (linhas 249-265). Copiar a estrutura inteira para `handleDefinirData(item, date)`:
```typescript
async function handleAlternarTarefa(item: Agenda2Item, concluida: boolean) {
  if (!ehTarefaDoCliente(item)) return
  setSalvandoId(item.id)
  setErroAcao(null)
  try {
    const result = await toggleTarefa(item.tarefa.tarefaId, concluida)
    if (result.error) {
      setErroAcao(MSG_SALVAR_FALHOU)
      return
    }
    handleRecarregar()
  } catch {
    setErroAcao(MSG_SALVAR_FALHOU)
  } finally {
    setSalvandoId(null)
  }
}
```
Trocar a chamada por `atualizarDataTarefa(item.tarefa.tarefaId, date ? format(date, "yyyy-MM-dd") : null)` (import de `atualizarDataTarefa` de `@/app/actions/tarefas`, onde já vem `toggleTarefa`). `MSG_SALVAR_FALHOU` está na linha 55. Passar `onDefinirData` ao `Agenda2ItemRow` (a renderização está em torno da linha 395, `podeAlterar={!isSupervisor}`). Não criar `useEffect` com `setState` síncrono (regra `react-hooks/set-state-in-effect`).

**Calendário (opcional, OQ-5):** `Agenda2Calendario.tsx` (props `podeAlterar`/`salvandoId` nas linhas 91-106, repasse nas 306-307 e 351-352) e `Agenda2CalendarioDia.tsx` (linhas 28-66) repassam handlers ao `Agenda2ItemRow`; seguir o mesmo repasse de `onAbrirFicha`.

---

### `components/clientes/SugerirTarefaDialog.tsx` (NOVO; component, request-response)

**Analogs combinados:**
1. Estrutura do diálogo: `components/agenda2/Agenda2ConcluirDialog.tsx` (corpo remontado por `key`, erro `role="alert"`, Cancelar ghost + botão principal).
2. Campos Select de tipo + Popover/Calendar: `components/clientes/ClienteDetailSheet.tsx` linhas 1535-1596.

**Imports pattern** (de `Agenda2ConcluirDialog.tsx` 1-17 + ficha):
```typescript
"use client"

import { format } from "date-fns"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { adicionarTarefa, getTiposTarefa } from "@/app/actions/tarefas"
```

**Casca + corpo remontado por key** (Agenda2ConcluirDialog 47-62):
```tsx
<Dialog open={open} onOpenChange={onOpenChange}>
  <DialogContent>
    <CorpoDialog key={`${open}-${clienteId ?? "none"}`} ... />
  </DialogContent>
</Dialog>
```

**Salvar** (copiar o try/catch de `Agenda2ConcluirDialogBody` 77-94 e a chamada de `ClienteDetailSheet.tsx` 693-701):
```typescript
const result = await adicionarTarefa(clienteId, tipoId, format(data, "yyyy-MM-dd"))
if (result.error) { setErro(ERRO_GENERICO); return }
onOpenChange(false)
```
Select/Popover (ficha 1537-1573): `Select value={tipoId} onValueChange={(v) => setTipoId(v ?? "")}`, `tipos.map(...)`, `Popover > PopoverTrigger "Selecionar data" + Calendar mode="single" selected onSelect`. Tipos vêm de `getTiposTarefa()` (ficha 384): carregar na abertura, com erro tratado de forma fixa; permitir QUALQUER tipo (OQ-1). Botões: "Agora não" (ghost, `onOpenChange(false)`) e "Marcar tarefa" (disabled sem `tipoId` ou `data` ou enquanto `salvando`). Título "Quer marcar uma tarefa com data?". Sem textarea (LGPD).

---

### `components/clientes/KanbanBoard.tsx` (component)

**Analog:** os dois handlers existentes. Exatamente 2 chamadas a `moverCard` (linhas 537 e 601).

**Imports** (linhas 25-27): acrescentar `import { SugerirTarefaDialog } from "@/components/clientes/SugerirTarefaDialog"`.

**Estado** (padrão das linhas 286-301): `const [sugestao, setSugestao] = useState<{ clienteId: string; nomeCliente: string; etapaLabel: string } | null>(null)`.

**Ponto 1 — `handleDragEnd`** (linhas 537-547). Já calcula `etapaLabel` após o sucesso:
```typescript
const result = await moverCard(activeId, targetEtapa, novaPosicao)
if (result.error) {
  setGrouped(previousGrouped)
  showToast("error", result.error.message)
  return
}
const etapaLabel = ETAPAS.find((e) => e.key === targetEtapa)?.label ?? targetEtapa
showToast("success", `Card movido para "${etapaLabel}".`)
// NOVO: if (sourceEtapa !== targetEtapa) setSugestao({ clienteId: activeId, nomeCliente: nomeExibicaoCliente(moving.razao_social, moving.nome_fantasia), etapaLabel })
```
(confirmar o nome da variável do cartão em memória no trecho anterior à linha 525; `nomeExibicaoCliente` já está importada na linha 47.)

**Ponto 2 — `handleMoverEtapaAdjacente`** (linhas 601-610, dentro de `try/finally`): mesmo `setSugestao` depois do `showToast("success", ...)`, usando `moving` (linha 568) e `destino`.

**Render** (ao lado de `<ClienteDetailSheet>` linhas 889-900):
```tsx
<SugerirTarefaDialog
  open={sugestao !== null}
  onOpenChange={(aberto) => { if (!aberto) setSugestao(null) }}
  clienteId={sugestao?.clienteId ?? null}
  nomeCliente={sugestao?.nomeCliente ?? ""}
  etapaLabel={sugestao?.etapaLabel ?? ""}
/>
```
Nunca chamar `setGrouped(previous)` a partir do diálogo. Pendências do dono a respeitar no plano: OQ-3 (só vendedor? `showResponsavel` distingue papel, linha 893) e OQ-4 (suprimir para `ETAPA_FINAL`).

---

### `tests/agenda2/agenda2-tarefas-query.test.ts` (test, dublê de Supabase)

**Analog:** o próprio arquivo. Estender o construtor encadeável (linha 35) com `is`:
```typescript
for (const metodo of ["not", "neq", "or", "gte", "lte", "eq", "order"]) {   // acrescentar "is"
  builder[metodo] = (...args: unknown[]) => { chamadasSpy(metodo, ...args); return builder }
}
```
`fakeRow` (71-88) já aceita `overrides`; usar `{ data_conclusao: null }` para sem data. `now` fixo `Date.UTC(2026, 8, 28, 15, 0)` (linha 63). Asserções de selo (`not`/`gte`/`lte`, linhas citadas na pesquisa 307-309) mudam DE PROPÓSITO para `or`; as da Lista/calendário não mudam. Registrar no SUMMARY.

---

### `tests/clientes/sugerir-tarefa-dialog.test.tsx` (NOVO; test, render)

**Analog:** `tests/clientes/kanban-card-filtrado.test.tsx` (cabeçalho `// @vitest-environment jsdom`, mocks e `buildClienteListItem`/`buildGrouped`, linhas 1-70):
```typescript
vi.mock("@/app/actions/funil", () => ({ moverCard: vi.fn() }))
vi.mock("@/components/clientes/ClienteDetailSheet", () => ({ ClienteDetailSheet: () => null }))
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }))
// NOVO: vi.mock("@/app/actions/tarefas", () => ({ adicionarTarefa: vi.fn(), getTiposTarefa: vi.fn() }))
```
Usar `buildClienteListItem` (nomes inventados). Cobrir: abre após `moverCard` ok com origem != destino (setas e drag); `moverCard` com erro -> sem diálogo; "Agora não" -> `adicionarTarefa` não chamada; "Marcar tarefa" desabilitado sem tipo/data; chamada única com `"AAAA-MM-DD"`.

---

## Shared Patterns

### Autorização somente por RLS
**Source:** `app/actions/tarefas.ts` linhas 19-25 (comentário) e 106-111 (retorno `generic`/`nao_encontrada`).
**Apply to:** todas as leituras/escritas novas. Nenhum filtro de dono nas listas; nenhuma checagem de papel como fronteira (`podeAlterar` é cosmético); só o selo mantém `.eq("clientes.responsavel", user.id)`.

### Erros com mensagem fixa, sem eco de dado
**Source:** `components/agenda2/Agenda2List.tsx` linha 55 (`MSG_SALVAR_FALHOU`) e `Agenda2ConcluirDialog.tsx` linha 19 (`ERRO_GENERICO`).
**Apply to:** handler de "Definir data", diálogo de sugestão, zod das ações de tarefa.

### Dia de hoje em São Paulo
**Source:** `lib/aderencia/registroDiario.ts` `diaLocalSaoPaulo(now)` (uso em `agenda2Tarefas.ts` 95 e 177).
**Apply to:** `mapRow(row, hoje)` do item sem data, calendário e selo. Nunca `new Date().toISOString().slice(0,10)`.

### Paginação
**Source:** `buscarPaginado` de `lib/supabase/queries/paginacao.ts` (uso em `agenda2Tarefas.ts` 102-120), sempre com `.order("id")` estável.
**Apply to:** a leitura sem data.

### Validação zod compartilhada
**Source:** `lib/validations/agenda2.ts` 94-112, 198.
**Apply to:** `adicionarTarefa`, `atualizarDataTarefa`; arquivo de schema puro (sem `next/*`).

### Revalidação
**Source:** `app/actions/tarefas.ts` linhas 47-49. Manter `/clientes` e `/agenda-2`.

## No Analog Found

Nenhum arquivo sem analog. O único elemento sem padrão pronto é a sintaxe PostgREST `or=(col.is.null,and(...))` do selo (A1 em RESEARCH): parte aninhada `and(...)` dentro de `or` já roda em `agenda2Tarefas.ts` 98-100; a combinação com `is.null` só se prova no Preview da staging.

## Guardas de escopo (para o gate do plano)

- `git diff --stat -- supabase/ app/actions/funil.ts components/agenda lib/agenda "app/(app)/agenda"` deve ficar vazio.
- `LIMITE_DIAS_TAREFAS_ATRASADAS === 90` inalterado.

## Metadata

**Analog search scope:** `lib/agenda2`, `lib/supabase/queries`, `lib/validations`, `app/actions`, `components/agenda2`, `components/clientes`, `components/ui`, `tests/agenda2`, `tests/clientes`
**Files scanned:** ~14 lidos (alguns por trechos)
**Pattern extraction date:** 2026-12-15
