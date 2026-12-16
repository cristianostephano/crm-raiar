import { addDays, parse } from "date-fns"

import {
  bucketDoItem,
  chaveDoDia,
  diasDaGradeDoMes,
  diasDaSemana,
  MAX_ITENS_NA_CELULA,
  type AgendaBucket,
  type CalendarioModo,
} from "@/lib/agenda/itens"

/**
 * Funções puras da Lista da Agenda 2 (Fase 31, AGD2-01/03/05/07) — uma
 * fonte só, alimentada pela tabela `agenda2_itens` (migration 0048,
 * 31-01-PLAN.md). Sem `next/*`, sem `@/lib/supabase/*`: importável por
 * Client Component, mesma postura de dependência-zero de
 * `lib/agenda/itens.ts`.
 *
 * Toda decisão de dia de calendário (atrasado/hoje/próximos) é SEMPRE de
 * `bucketDoItem()`, importada de `lib/agenda/itens.ts` — nenhuma comparação
 * de data nova vive aqui, nenhum corte de horizonte novo (D-01/D-03,
 * correção 6 do 31-01-PLAN.md). A Agenda atual não é editada nesta fase.
 *
 * Nenhuma função deste arquivo reordena itens — a ordem vem do SQL (data,
 * criação, id) e é preservada ponta a ponta (D-08). A única exceção é
 * `vendedoresDaAgenda2`, que ordena as OPÇÕES do filtro por nome (não os
 * itens da lista).
 *
 * `responsavel` é o nome escolhido para `vendedor_id` justamente para
 * reusar `filtrarPorVendedor` (de `lib/agenda/itens.ts`) sem nenhuma
 * alteração — D-17. A Lista chama `filtrarPorVendedor` diretamente; este
 * arquivo não reexporta nem reimplementa essa função.
 *
 * `visivelNaListaAgenda2` materializa a correção 7 do 31-01-PLAN.md: com
 * só atrasado/hoje/próximos, um item concluído ontem ficaria preso em
 * "Atrasado" para sempre. A regra: todo pendente é visível; todo item de
 * hoje ou do futuro é visível (pendente ou concluído); um concluído de data
 * passada só é visível se foi alterado HOJE (D-05, para o vendedor poder
 * desmarcar um clique errado sem precisar procurar no calendário).
 *
 * Quick 261103-j1v: o arquivo agora tem DUAS fontes — as visitas anotadas à
 * mão (tabela `agenda2_itens`) e as tarefas com data das fichas dos clientes
 * (lidas da tabela `tarefas`, nada copiado). Os itens de tarefa são
 * `Agenda2Item` com o campo opcional `tarefa` preenchido e passam por TODAS
 * as regras acima sem mudança. A única "ordenação" nova é a intercalação de
 * duas listas JÁ ordenadas pelo banco (`mesclarAgenda2PorData`).
 *
 * Fase 34 (D-01): tarefas abertas SEM data na ficha também chegam à Agenda,
 * como item de hoje com `tarefa.semData`. As seções e o atraso tratam
 * `semData` como "hoje" / "nunca atrasado" sem mexer em `bucketDoItem`
 * (autoridade única de dia, usada também pela Agenda antiga). Nenhuma leitura
 * de data a partir de texto neste arquivo.
 */

/** Etiqueta mostrada nos itens que vêm das fichas dos clientes. */
export const ROTULO_TAREFA_DO_CLIENTE = "Tarefa do cliente"

/** Etiqueta mostrada no lugar da data nos itens de tarefa sem data (Fase 34,
 * D-01): o dono quer que o vendedor olhe a tarefa e defina uma data. */
export const ROTULO_SEM_DATA = "Sem data — defina uma"

/** Prefixo do `id` de um item de tarefa: nunca colide com um id manual (uuid
 * puro) e é recusado pela validação de uuid das ações manuais. */
export const PREFIXO_ID_TAREFA = "tarefa-"

/** Aviso fixo quando só a leitura das tarefas falha (as visitas manuais
 * continuam na tela). */
export const MSG_TAREFAS_NAO_CARREGARAM = "Tarefas do cliente não carregaram."

/** Tarefa ABERTA com mais de tantos dias de atraso não entra na Lista nem no
 * número do menu (continua na ficha e no calendário). Constante única,
 * ajustável a pedido do dono (P-14). */
export const LIMITE_DIAS_TAREFAS_ATRASADAS = 90

/** Dados da tarefa de ficha por trás de um item da Agenda. */
export type Agenda2TarefaInfo = {
  /** uuid cru da tarefa (o que `toggleTarefa` recebe). */
  tarefaId: string
  clienteId: string
  /** Nome do tipo da tarefa (ex.: "Visitar"). */
  tipoNome: string
  /** Presente só quando a tarefa da ficha está sem `data_conclusao`: a camada
   * de consulta projeta o item em hoje (São Paulo) e a tela mostra a etiqueta
   * no lugar da data (Fase 34, D-01). Opcional para não quebrar construtores
   * existentes. */
  semData?: true
}

/** Uma linha de `agenda2_itens`, já mapeada para camelCase pela camada de
 * consulta. */
export type Agenda2Item = {
  id: string
  nomeCliente: string
  bairro: string
  /** YYYY-MM-DD, texto cru vindo do banco. */
  data: string
  concluido: boolean
  /** timestamptz ISO completo vindo do banco. */
  atualizadoEm: string
  /** "Motivo da visita" (coluna o_que_fazer): o que o vendedor pretende fazer; null quando vazio. */
  oQueFazer: string | null
  /** "O que foi feito" (coluna o_que_foi_feito): o resultado ou o combinado; null quando vazio. */
  oQueFoiFeito: string | null
  /** = vendedor_id — nome escolhido para reusar `filtrarPorVendedor` sem
   * alteração (D-17). */
  responsavel: string | null
  /** "Nome Sobrenome" do dono, para o Supervisor ver de quem é o item. */
  responsavelNome: string | null
  /** Presente SÓ nos itens que vêm de uma tarefa da ficha do cliente
   * (quick 261103-j1v); ausente = visita anotada à mão. */
  tarefa?: Agenda2TarefaInfo
}

/** `id` do item da Agenda para a tarefa `tarefaId` ("tarefa-" + uuid). */
export function idDoItemDeTarefa(tarefaId: string): string {
  return PREFIXO_ID_TAREFA + tarefaId
}

/** Item que vem de uma tarefa da ficha do cliente (tem o campo `tarefa`). */
export function ehTarefaDoCliente(
  item: Agenda2Item
): item is Agenda2Item & { tarefa: Agenda2TarefaInfo } {
  return item.tarefa !== undefined
}

/**
 * Dia (AAAA-MM-DD) que fica `LIMITE_DIAS_TAREFAS_ATRASADAS` dias antes de
 * `hojeSaoPaulo`. Lista e número do menu usam o MESMO limite calculado aqui.
 * Usa `parse` (formato fixo) + `addDays` + `chaveDoDia` — nunca o construtor cru
 * de data com texto (a guarda de fonte de tests/agenda2/itens.test.ts proíbe a
 * outra função de leitura de data neste arquivo).
 */
export function limiteInferiorTarefasAbertas(hojeSaoPaulo: string): string {
  const hoje = parse(hojeSaoPaulo, "yyyy-MM-dd", new Date())

  return chaveDoDia(addDays(hoje, -LIMITE_DIAS_TAREFAS_ATRASADAS))
}

/**
 * Intercala duas listas JÁ ordenadas por `data` (comparação de TEXTO
 * AAAA-MM-DD): no mesmo dia, o item manual vem antes da tarefa. Não ordena
 * nenhuma das fontes (cada uma mantém a ordem que o banco decidiu), não
 * altera as listas de entrada e o tamanho do resultado é a soma dos dois.
 */
export function mesclarAgenda2PorData(
  manuais: Agenda2Item[],
  tarefas: Agenda2Item[]
): Agenda2Item[] {
  const resultado: Agenda2Item[] = []
  let i = 0
  let j = 0

  while (i < manuais.length && j < tarefas.length) {
    if (manuais[i].data <= tarefas[j].data) {
      resultado.push(manuais[i])
      i++
    } else {
      resultado.push(tarefas[j])
      j++
    }
  }
  while (i < manuais.length) resultado.push(manuais[i++])
  while (j < tarefas.length) resultado.push(tarefas[j++])

  return resultado
}

export type Agenda2Agrupada = Record<AgendaBucket, Agenda2Item[]>

/**
 * Reparte a lista recebida nas três seções, numa única passagem, sem
 * ordenar (mesma forma de `agruparAgenda` em `lib/agenda/itens.ts`). A soma
 * dos tamanhos das três seções de saída é sempre igual ao tamanho da lista
 * de entrada (partição verdadeira). Item de tarefa sem data (`tarefa.semData`,
 * Fase 34) cai SEMPRE em "hoje", mesmo se a tela ficar aberta depois da
 * meia-noite.
 */
export function agruparAgenda2(
  itens: Agenda2Item[],
  now: Date = new Date()
): Agenda2Agrupada {
  const agrupado: Agenda2Agrupada = { atrasado: [], hoje: [], proximos: [] }

  for (const item of itens) {
    const bucket: AgendaBucket = item.tarefa?.semData
      ? "hoje"
      : bucketDoItem(item.data, now)
    agrupado[bucket].push(item)
  }

  return agrupado
}

/**
 * Decide se um item deve aparecer na Lista (correção 7 do 31-01-PLAN.md).
 * Três casos, nesta ordem:
 * 1. Pendente (não concluído) — sempre visível, qualquer data.
 * 2. Concluído de hoje ou do futuro — sempre visível (D-04), riscado na
 *    tela.
 * 3. Concluído de data passada — visível só se foi alterado HOJE (D-05);
 *    `atualizadoEm` é um instante completo, e `bucketDoItem` continua
 *    decidindo o dia de calendário local a partir dele, exatamente como
 *    decide a partir de `data`.
 */
export function visivelNaListaAgenda2(
  item: Agenda2Item,
  now: Date = new Date()
): boolean {
  if (!item.concluido) return true
  if (bucketDoItem(item.data, now) !== "atrasado") return true
  return bucketDoItem(item.atualizadoEm, now) === "hoje"
}

/**
 * Filtra pela regra de `visivelNaListaAgenda2`, preservando a ordem de
 * entrada.
 */
export function itensDaListaAgenda2(
  itens: Agenda2Item[],
  now: Date = new Date()
): Agenda2Item[] {
  return itens.filter((item) => visivelNaListaAgenda2(item, now))
}

/**
 * Extrai os vendedores distintos presentes na lista (par `responsavel` +
 * `responsavelNome`), descartando item sem um dos dois. Ordenado por nome
 * com `localeCompare` em `pt-BR` — mesmo corpo de `vendedoresDaAgenda`
 * (`lib/agenda/itens.ts`), copiado localmente e tipado para `Agenda2Item`
 * para não editar a Agenda atual. As opções do filtro vêm sempre dos
 * próprios itens já carregados, nunca de uma consulta separada.
 */
export function vendedoresDaAgenda2(
  itens: Agenda2Item[]
): { id: string; nome: string }[] {
  const porId = new Map<string, string>()

  for (const item of itens) {
    if (!item.responsavel || !item.responsavelNome) continue
    if (!porId.has(item.responsavel)) {
      porId.set(item.responsavel, item.responsavelNome)
    }
  }

  return Array.from(porId, ([id, nome]) => ({ id, nome })).sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR")
  )
}

/** Normalização local usada só por `existeItemParecido`: apara as pontas,
 * colapsa espaços internos em um, e ignora caixa (locale pt-BR). */
function normalizarNomeParaComparacao(texto: string): string {
  return texto.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR")
}

/**
 * Aviso de possível duplicado (D-07) — nunca um bloqueio, a tela decide
 * deixar criar mesmo assim. "Parecido" = mesmo nome (ignorando caixa e
 * espaços) E mesma data. Datas são comparadas como TEXTO
 * (`item.data === candidato.data`), imune a fuso — nenhuma conversão para
 * objeto de data. `ignorarId` exclui o próprio item da checagem (uso: tela
 * de edição). Checagem feita sobre a lista já carregada, sem ida ao banco.
 *
 * Desde a quick 261103-j1v a lista carregada também traz os itens de
 * tarefa das fichas, então o aviso os enxerga; para eles `nomeCliente` é o
 * nome EXIBIDO (Nome Fantasia, senão razão social) e a comparação é por ele.
 * Item de tarefa sem data (`tarefa.semData`, Fase 34) é ignorado: a data dele
 * é só a projeção de "hoje", não uma visita marcada.
 */
export function existeItemParecido(
  itens: Agenda2Item[],
  candidato: { nomeCliente: string; data: string },
  ignorarId: string | null = null
): boolean {
  const nomeCandidato = normalizarNomeParaComparacao(candidato.nomeCliente)

  return itens.some((item) => {
    if (item.id === ignorarId) return false
    if (item.tarefa?.semData) return false
    return (
      normalizarNomeParaComparacao(item.nomeCliente) === nomeCandidato &&
      item.data === candidato.data
    )
  })
}

// ---------------------------------------------------------------------------
// Calendário da Agenda 2 (Fase 32, AGD2-08)
//
// Cópias tipadas para `Agenda2Item` das funções de calendário de
// `lib/agenda/itens.ts` (D-27): a Agenda atual não é editada nem
// generalizada, só importada (bucketDoItem, chaveDoDia, diasDaGradeDoMes,
// diasDaSemana). Continua tudo puro — sem Next, sem cliente de banco.
// ---------------------------------------------------------------------------

/**
 * Cópia de `estaAtrasado` (lib/agenda/itens.ts) tipada para Agenda2Item. A
 * decisão de dia continua em `bucketDoItem` (nenhuma comparação nova de
 * data). Mudança: concluído nunca é atrasado — fica riscado, sem vermelho
 * (D-29). Item de tarefa sem data nunca é atrasado (Fase 34, D-01).
 */
export function estaAtrasadoAgenda2(
  item: Agenda2Item,
  now: Date = new Date()
): boolean {
  return (
    !item.concluido &&
    !item.tarefa?.semData &&
    bucketDoItem(item.data, now) === "atrasado"
  )
}

/**
 * Cópia de `agruparPorData` (lib/agenda/itens.ts) tipada para Agenda2Item.
 * A chave é `item.data` verbatim (texto com texto, nunca convertido para
 * data) e a ordem de entrada é preservada dentro de cada dia (D-08).
 */
export function agruparPorDataAgenda2(
  itens: Agenda2Item[]
): Map<string, Agenda2Item[]> {
  const porData = new Map<string, Agenda2Item[]>()

  for (const item of itens) {
    const doDia = porData.get(item.data)
    if (doDia) {
      doDia.push(item)
    } else {
      porData.set(item.data, [item])
    }
  }

  return porData
}

/**
 * Cópia de `itensDoDia` (lib/agenda/itens.ts) tipada para Agenda2Item. Dia
 * sem itens devolve lista vazia, nunca undefined.
 */
export function itensDoDiaAgenda2(
  porData: Map<string, Agenda2Item[]>,
  dia: Date
): Agenda2Item[] {
  return porData.get(chaveDoDia(dia)) ?? []
}

/**
 * Cópia de `dividirCelula` (lib/agenda/itens.ts) tipada para Agenda2Item.
 * Os itens visíveis e o excedente saem do mesmo arranjo, então nunca
 * discordam entre si.
 */
export function dividirCelulaAgenda2(
  itens: Agenda2Item[],
  maxVisiveis: number = MAX_ITENS_NA_CELULA
): { visiveis: Agenda2Item[]; excedente: number } {
  const visiveis = itens.slice(0, maxVisiveis)

  return { visiveis, excedente: itens.length - visiveis.length }
}

/**
 * Primeiro e último dia VISÍVEIS do calendário (grade do mês, 7 dias de
 * segunda a domingo, ou o dia). Substitui `intervaloDeHistorico` da Agenda
 * atual com uma diferença deliberada: NÃO apara em "ontem" e nunca devolve
 * null — a Agenda 2 tem uma fonte só e o calendário mostra passado, hoje e
 * futuro do período visível (D-28). Toda grade de mês tem no máximo 41 dias
 * de distância entre as pontas, dentro do teto de 45 da validação do
 * intervalo.
 */
export function intervaloVisivelAgenda2(
  referencia: Date,
  modo: CalendarioModo
): { inicio: string; fim: string } {
  const dias =
    modo === "mes"
      ? diasDaGradeDoMes(referencia)
      : modo === "semana"
        ? diasDaSemana(referencia)
        : [referencia]

  return {
    inicio: chaveDoDia(dias[0]),
    fim: chaveDoDia(dias[dias.length - 1]),
  }
}
