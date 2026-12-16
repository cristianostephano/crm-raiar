import { addDays } from "date-fns"

import { chaveDoDia } from "@/lib/agenda/itens"
import {
  idDoItemDeTarefa,
  limiteInferiorTarefasAbertas,
  mesclarAgenda2PorData,
  type Agenda2Item,
} from "@/lib/agenda2/itens"
import { nomeExibicaoCliente } from "@/lib/clientes/nomeExibicao"
import { diaLocalSaoPaulo } from "@/lib/aderencia/registroDiario"
import type { StatusAcompanhamento } from "@/lib/supabase/queries/clientes"
import { buscarPaginado } from "@/lib/supabase/queries/paginacao"
import { createClient } from "@/lib/supabase/server"

/**
 * Leitura direta das TAREFAS das fichas dos clientes para a Agenda 2 (quick
 * 261103-j1v; Fase 34, D-01/D-06/D-BADGE). Quatro leituras, todas SÓ LEITURA:
 *
 * - `getTarefasClienteAgenda2()`: alimenta a Lista. Leitura COM data: corte
 *   folgado de leitura (custo/egress, free tier) — tarefa ABERTA com no
 *   máximo `LIMITE_DIAS_TAREFAS_ATRASADAS` dias de atraso (P-14), OU data de
 *   ontem em diante, OU concluída nas últimas 48h. Quem decide o que de fato
 *   aparece é `visivelNaListaAgenda2` (lib/agenda2/itens.ts). Mais a leitura
 *   SEM data (privada, `lerTarefasSemData`): toda tarefa ABERTA sem
 *   `data_conclusao`, sem limite de dias (não há data para envelhecer),
 *   projetada em hoje (São Paulo) com `tarefa.semData` (D-01).
 * - `getTarefasClienteAgenda2Periodo()`: alimenta o calendário — só o período
 *   visível (abertas E concluídas), sem o limite de 90 dias. A validação do
 *   intervalo fica na Server Action. As tarefas sem data só entram quando o
 *   período contém hoje.
 * - `getTarefasClientePendentesCount()`: número do selo do menu (só dos
 *   PRÓPRIOS clientes; abertas sem data OU até hoje em São Paulo com o mesmo
 *   limite de 90 dias).
 *
 * Clientes encerrados E perdidos ficam fora das quatro leituras, por UMA
 * constante privada (D-06): as tarefas deles continuam só na ficha.
 *
 * Por que NÃO reusar `agenda_do_vendedor()` (P-01): ela devolve só a razão
 * social (sem Nome Fantasia), só tarefas ABERTAS (a Agenda precisa das
 * concluídas para riscar e para o calendário de dias passados) e não tem
 * recorte de período; mudar o retorno exigiria recriar a função e mexeria no
 * contrato da Agenda antiga. Por isso: leitura direta da tabela `tarefas`,
 * embutindo cliente, tipo e responsável. Nenhuma migration.
 *
 * Minimização (LGPD): só as colunas de `SELECT_TAREFAS_AGENDA2` — nome do
 * cliente (empresa), responsável, status, tipo, data e conclusão. Nada de
 * CNPJ, telefone, e-mail nem contato. Nada é copiado para outra tabela (D-07).
 *
 * Nenhum filtro de dono e nenhuma checagem de papel nas leituras de lista
 * (a RLS de `clientes`/`tarefas` escopa: vendedor vê os seus clientes,
 * Supervisor vê o time); o selo tem filtro de dono só de APRESENTAÇÃO (ver
 * `getTarefasClientePendentesCount`). Nenhuma chamada de RPC, nenhuma
 * escrita, nenhum log.
 *
 * Risco residual (Pitfall 7): as sintaxes `or=(data_conclusao.is.null,and(...))`
 * do selo e `clientes.status_acompanhamento=not.in.(...)` em recurso embutido
 * só se provam de verdade contra o PostgREST real (Preview da staging).
 */

/** Texto exato do select (a prova estática do esquema importa esta constante). */
export const SELECT_TAREFAS_AGENDA2 =
  "id, cliente_id, data_conclusao, concluida, concluida_em, tipos_tarefa(nome), clientes!inner(razao_social, nome_fantasia, responsavel, status_acompanhamento, profiles(nome, sobrenome))"

/**
 * D-06 (decisão do dono): tarefas de clientes PERDIDOS (e ENCERRADOS, como já
 * era) não entram em nenhuma leitura da Agenda nem no selo; continuam na
 * ficha. É regra de EXIBIÇÃO, não de permissão (a RLS não muda). "ganho" e
 * "em_andamento" continuam na Agenda. Valores do enum real
 * `status_acompanhamento_enum` (migrations 0002 e 0035).
 */
const STATUS_CLIENTE_FORA_DA_AGENDA = [
  "encerrado",
  "perdido",
] as const satisfies readonly StatusAcompanhamento[]

/** Lista entre parênteses para o `not ... in` do PostgREST. A string vem só
 * das literais fixas acima, nunca de entrada de usuário. */
const FILTRO_STATUS_FORA_DA_AGENDA = `(${STATUS_CLIENTE_FORA_DA_AGENDA.join(",")})`

type ClienteServidor = Awaited<ReturnType<typeof createClient>>

type TarefaAgenda2Row = {
  id: string
  cliente_id: string
  /** null = tarefa aberta sem data na ficha (Fase 34, D-01). */
  data_conclusao: string | null
  concluida: boolean
  concluida_em: string | null
  tipos_tarefa: { nome: string } | null
  clientes: {
    razao_social: string | null
    nome_fantasia: string | null
    responsavel: string
    status_acompanhamento: string
    profiles: { nome: string; sobrenome: string } | null
  } | null
}

function mapRow(row: TarefaAgenda2Row, hojeSaoPaulo: string): Agenda2Item {
  const cliente = row.clientes
  const semData = row.data_conclusao === null
  const data = row.data_conclusao ?? hojeSaoPaulo
  return {
    id: idDoItemDeTarefa(row.id),
    nomeCliente: nomeExibicaoCliente(cliente?.razao_social, cliente?.nome_fantasia),
    // Cliente não tem coluna de bairro (só a Agenda manual tem).
    bairro: "",
    data,
    concluido: row.concluida,
    atualizadoEm: row.concluida_em ?? data,
    oQueFazer: null,
    oQueFoiFeito: null,
    responsavel: cliente?.responsavel ?? null,
    responsavelNome: cliente?.profiles
      ? `${cliente.profiles.nome} ${cliente.profiles.sobrenome}`
      : null,
    tarefa: {
      tarefaId: row.id,
      clienteId: row.cliente_id,
      tipoNome: row.tipos_tarefa?.nome ?? "Tarefa",
      ...(semData ? { semData: true as const } : {}),
    },
  }
}

/** Leitura COM data da Lista: corte folgado, 90 dias nas abertas (D-02). */
async function lerTarefasComDataDaLista(
  supabase: ClienteServidor,
  now: Date
): Promise<TarefaAgenda2Row[]> {
  const limiteAbertas = limiteInferiorTarefasAbertas(diaLocalSaoPaulo(now))
  const limiteData = chaveDoDia(addDays(now, -1))
  const limiteInstante = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString()
  const filtroRecente =
    `and(concluida.eq.false,data_conclusao.gte.${limiteAbertas}),` +
    `data_conclusao.gte.${limiteData},concluida_em.gte.${limiteInstante}`

  const rows = await buscarPaginado<TarefaAgenda2Row>(async (inicio, fim) => {
    const { data, error } = await supabase
      .from("tarefas")
      .select(SELECT_TAREFAS_AGENDA2)
      .not("data_conclusao", "is", null)
      .not("clientes.status_acompanhamento", "in", FILTRO_STATUS_FORA_DA_AGENDA)
      .or(filtroRecente)
      .order("data_conclusao", { ascending: true })
      .order("criado_em", { ascending: true })
      .order("id", { ascending: true })
      .range(inicio, fim)

    return { data: data as unknown as TarefaAgenda2Row[] | null, error }
  })

  if (rows === null) {
    throw new Error("Falha ao carregar as tarefas da Agenda: leitura paginada incompleta")
  }

  return rows
}

/**
 * Tarefas ABERTAS sem `data_conclusao` (Fase 34, D-01). Sem filtro de dono
 * (a RLS escopa), sem função do banco, sem limite de dias (não há data para
 * envelhecer — D-02), mesmo `SELECT_TAREFAS_AGENDA2`. Não exportada.
 */
async function lerTarefasSemData(supabase: ClienteServidor): Promise<TarefaAgenda2Row[]> {
  const rows = await buscarPaginado<TarefaAgenda2Row>(async (inicio, fim) => {
    const { data, error } = await supabase
      .from("tarefas")
      .select(SELECT_TAREFAS_AGENDA2)
      .is("data_conclusao", null)
      .eq("concluida", false)
      .not("clientes.status_acompanhamento", "in", FILTRO_STATUS_FORA_DA_AGENDA)
      .order("criado_em", { ascending: true })
      .order("id", { ascending: true })
      .range(inicio, fim)

    return { data: data as unknown as TarefaAgenda2Row[] | null, error }
  })

  if (rows === null) {
    throw new Error(
      "Falha ao carregar as tarefas sem data da Agenda: leitura paginada incompleta"
    )
  }

  return rows
}

/**
 * AGD2 / quick 261103-j1v + Fase 34: tarefas para a Lista (corte folgado, 90
 * dias nas abertas com data) mais as abertas sem data, projetadas em hoje. Se
 * qualquer leitura falhar a função rejeita (o consumidor já transforma isso em
 * `tarefasFalharam: true`).
 */
export async function getTarefasClienteAgenda2(
  now: Date = new Date()
): Promise<Agenda2Item[]> {
  const supabase = await createClient()
  const hoje = diaLocalSaoPaulo(now)

  const [comData, semData] = await Promise.all([
    lerTarefasComDataDaLista(supabase, now),
    lerTarefasSemData(supabase),
  ])

  // Com data primeiro: no mesmo dia, a ordem do banco vem antes das sem data.
  return mesclarAgenda2PorData(
    comData.map((row) => mapRow(row, hoje)),
    semData.map((row) => mapRow(row, hoje))
  )
}

/**
 * Tarefas do calendário entre `inicio` e `fim` (AAAA-MM-DD, inclusive nas
 * duas pontas), abertas e concluídas, sem o limite de 90 dias. As abertas sem
 * data só são lidas (e entram no dia de hoje) quando o período contém hoje.
 */
export async function getTarefasClienteAgenda2Periodo(
  inicio: string,
  fim: string,
  now: Date = new Date()
): Promise<Agenda2Item[]> {
  const supabase = await createClient()
  const hoje = diaLocalSaoPaulo(now)
  // Comparação de TEXTO AAAA-MM-DD (nunca conversão para data).
  const incluiHoje = inicio <= hoje && hoje <= fim

  const lerComData = async (): Promise<TarefaAgenda2Row[]> => {
    const rows = await buscarPaginado<TarefaAgenda2Row>(async (de, ate) => {
      const { data, error } = await supabase
        .from("tarefas")
        .select(SELECT_TAREFAS_AGENDA2)
        .not("data_conclusao", "is", null)
        .not("clientes.status_acompanhamento", "in", FILTRO_STATUS_FORA_DA_AGENDA)
        .gte("data_conclusao", inicio)
        .lte("data_conclusao", fim)
        .order("data_conclusao", { ascending: true })
        .order("criado_em", { ascending: true })
        .order("id", { ascending: true })
        .range(de, ate)

      return { data: data as unknown as TarefaAgenda2Row[] | null, error }
    })

    if (rows === null) {
      throw new Error(
        "Falha ao carregar as tarefas do calendário da Agenda: leitura paginada incompleta"
      )
    }

    return rows
  }

  const [comData, semData] = await Promise.all([
    lerComData(),
    incluiHoje ? lerTarefasSemData(supabase) : Promise.resolve<TarefaAgenda2Row[]>([]),
  ])

  return mesclarAgenda2PorData(
    comData.map((row) => mapRow(row, hoje)),
    semData.map((row) => mapRow(row, hoje))
  )
}

/**
 * Selo do menu: tarefas ABERTAS dos PRÓPRIOS clientes do usuário, sem data OU
 * com data entre o limite de 90 dias e HOJE (dia de São Paulo), numa ÚNICA
 * consulta de contagem. Clientes encerrados e perdidos ficam de fora (D-06).
 *
 * O filtro de dono (`clientes.responsavel = usuário da sessão`) é filtro de
 * APRESENTAÇÃO: decide QUAL número aparece no menu (só os PRÓPRIOS clientes,
 * também para o Supervisor, cuja RLS é mais ampla — sem o filtro o selo dele
 * viraria o total do time; mesma divergência deliberada de
 * `getAgenda2PendentesCount`). NÃO é fronteira de permissão: quem decide o que
 * pode ser lido é a RLS de `tarefas`/`clientes`. Como dono e status ficam FORA
 * do `or` (AND de topo) e não há cliente administrativo, chave de serviço nem
 * função do banco, o selo só pode ESTREITAR o que a RLS deixa ver, nunca
 * alargar. Usa o mesmo limite de 90 dias da Lista.
 *
 * Em erro a função rejeita; o layout transforma a rejeição em 0
 * (`Promise.allSettled`), sem derrubar menu nem página.
 */
export async function getTarefasClientePendentesCount(
  now: Date = new Date()
): Promise<number> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return 0

  const hoje = diaLocalSaoPaulo(now)
  const limite = limiteInferiorTarefasAbertas(hoje)

  const { count, error } = await supabase
    .from("tarefas")
    .select("id, clientes!inner(responsavel, status_acompanhamento)", {
      count: "exact",
      head: true,
    })
    .eq("concluida", false)
    .or(`data_conclusao.is.null,and(data_conclusao.gte.${limite},data_conclusao.lte.${hoje})`)
    .eq("clientes.responsavel", user.id)
    .not("clientes.status_acompanhamento", "in", FILTRO_STATUS_FORA_DA_AGENDA)

  if (error) {
    throw new Error(`Falha ao contar as tarefas da Agenda: ${error.message}`)
  }

  return count ?? 0
}
