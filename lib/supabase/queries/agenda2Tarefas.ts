import { addDays } from "date-fns"

import { chaveDoDia } from "@/lib/agenda/itens"
import {
  idDoItemDeTarefa,
  limiteInferiorTarefasAbertas,
  type Agenda2Item,
} from "@/lib/agenda2/itens"
import { nomeExibicaoCliente } from "@/lib/clientes/nomeExibicao"
import { diaLocalSaoPaulo } from "@/lib/aderencia/registroDiario"
import { buscarPaginado } from "@/lib/supabase/queries/paginacao"
import { createClient } from "@/lib/supabase/server"

/**
 * Leitura direta das TAREFAS COM DATA das fichas dos clientes para a Agenda
 * 2 (quick 261103-j1v). Três funções, todas SÓ LEITURA:
 *
 * - `getTarefasClienteAgenda2()`: alimenta a Lista. Corte folgado de leitura
 *   (custo/egress, free tier): tarefa ABERTA com no máximo
 *   `LIMITE_DIAS_TAREFAS_ATRASADAS` dias de atraso (P-14), OU data de ontem
 *   em diante, OU concluída nas últimas 48h. Quem decide o que de fato
 *   aparece é `visivelNaListaAgenda2` (lib/agenda2/itens.ts).
 * - `getTarefasClienteAgenda2Periodo()`: alimenta o calendário — só o período
 *   visível (abertas E concluídas), sem o limite de 90 dias. A validação do
 *   intervalo fica na Server Action.
 * - `getTarefasClientePendentesCount()`: número do selo do menu (só dos
 *   PRÓPRIOS clientes, até hoje em São Paulo, mesmo limite de 90 dias).
 *
 * Por que NÃO reusar `agenda_do_vendedor()` (P-01): ela devolve só a razão
 * social (sem Nome Fantasia), só tarefas ABERTAS (a Agenda precisa das
 * concluídas para riscar e para o calendário de dias passados) e não tem
 * recorte de período; mudar o retorno exigiria recriar a função e mexeria no
 * contrato da Agenda antiga. Por isso: leitura direta da tabela `tarefas`,
 * embutindo cliente (não encerrado), tipo e responsável. Nenhuma migration.
 *
 * Minimização (LGPD): só as colunas de `SELECT_TAREFAS_AGENDA2` — nome do
 * cliente (empresa), responsável, status, tipo, data e conclusão. Nada de
 * CNPJ, telefone, e-mail nem contato. Nada é copiado para outra tabela (D-07).
 *
 * Nenhum filtro de dono e nenhuma checagem de papel nas duas leituras de
 * lista (a RLS de `clientes`/`tarefas` escopa: vendedor vê os seus clientes,
 * Supervisor vê o time), nenhuma chamada de RPC, nenhuma escrita.
 */

/** Texto exato do select (a prova estática do esquema importa esta constante). */
export const SELECT_TAREFAS_AGENDA2 =
  "id, cliente_id, data_conclusao, concluida, concluida_em, tipos_tarefa(nome), clientes!inner(razao_social, nome_fantasia, responsavel, status_acompanhamento, profiles(nome, sobrenome))"

type TarefaAgenda2Row = {
  id: string
  cliente_id: string
  data_conclusao: string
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

function mapRow(row: TarefaAgenda2Row): Agenda2Item {
  const cliente = row.clientes
  return {
    id: idDoItemDeTarefa(row.id),
    nomeCliente: nomeExibicaoCliente(cliente?.razao_social, cliente?.nome_fantasia),
    // Cliente não tem coluna de bairro (só a Agenda manual tem).
    bairro: "",
    data: row.data_conclusao,
    concluido: row.concluida,
    atualizadoEm: row.concluida_em ?? row.data_conclusao,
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
    },
  }
}

/** AGD2 / quick 261103-j1v: tarefas para a Lista (corte folgado, 90 dias nas abertas). */
export async function getTarefasClienteAgenda2(
  now: Date = new Date()
): Promise<Agenda2Item[]> {
  const supabase = await createClient()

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
      .neq("clientes.status_acompanhamento", "encerrado")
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

  return rows.map((row) => mapRow(row))
}

/**
 * Tarefas do calendário entre `inicio` e `fim` (AAAA-MM-DD, inclusive nas
 * duas pontas), abertas e concluídas, sem o limite de 90 dias.
 */
export async function getTarefasClienteAgenda2Periodo(
  inicio: string,
  fim: string
): Promise<Agenda2Item[]> {
  const supabase = await createClient()

  const rows = await buscarPaginado<TarefaAgenda2Row>(async (de, ate) => {
    const { data, error } = await supabase
      .from("tarefas")
      .select(SELECT_TAREFAS_AGENDA2)
      .not("data_conclusao", "is", null)
      .neq("clientes.status_acompanhamento", "encerrado")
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

  return rows.map((row) => mapRow(row))
}

/**
 * Selo do menu: tarefas ABERTAS, com data entre o limite de 90 dias e HOJE
 * (dia de São Paulo), dos PRÓPRIOS clientes do usuário. Filtro de dono
 * EXPLÍCITO (`clientes.responsavel`): a RLS do Supervisor é mais ampla, e sem
 * o filtro o selo dele viraria o total do time — mesma divergência
 * deliberada documentada em `getAgenda2PendentesCount`. Usa o mesmo limite de
 * 90 dias da Lista para menu e Lista concordarem.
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
    .not("data_conclusao", "is", null)
    .gte("data_conclusao", limite)
    .lte("data_conclusao", hoje)
    .eq("clientes.responsavel", user.id)
    .neq("clientes.status_acompanhamento", "encerrado")

  if (error) {
    throw new Error(`Falha ao contar as tarefas da Agenda: ${error.message}`)
  }

  return count ?? 0
}
