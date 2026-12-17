"use server"

import { revalidatePath } from "next/cache"

import { ETAPA_FINAL, type EtapaKey } from "@/lib/funil/etapas"
import {
  camposFaltandoParaGanho,
  mensagemFichaIncompleta,
} from "@/lib/funil/fichaParaGanho"
import {
  isFrequenciaVisita,
  type FrequenciaVisita,
} from "@/lib/funil/frequencia"
import { createClient } from "@/lib/supabase/server"
import {
  getDiario,
  getHistorico,
  getMotivosPerdaAtivos,
  type DiarioEntry,
  type HistoricoEntry,
  type LookupOption,
  type StatusAcompanhamento,
} from "@/lib/supabase/queries/clientes"

export type MoverCardErrorCode =
  | "cliente_nao_encontrado"
  | "ganho_travado"
  | "mover_falhou"

export type MoverCardResult =
  | { data: true; error?: undefined }
  | { data?: undefined; error: { code: MoverCardErrorCode; message: string } }

/**
 * Moves a cliente's funil card to a new stage/position (FUN-02/FUN-03),
 * calling the `mover_card_funil` RPC from 02-01 — never a raw client-side
 * UPDATE, so RLS on the underlying `clientes` UPDATE stays the single
 * authorization boundary (T-02-13).
 *
 * The pre-check SELECT below is scoped by the exact same RLS policy as the
 * UPDATE ("vendedor edita os proprios clientes, supervisor edita todos"'s
 * SELECT counterpart) — if a Vendedor's `clienteId` belongs to another
 * vendedor, this SELECT returns no row and the action fails closed with
 * `cliente_nao_encontrado` before ever calling the RPC. This is also where
 * the "ganho" edge case (T-02-14) is caught with a friendly message instead
 * of letting the DB CHECK constraint throw — the constraint remains the
 * real backstop if this guard is ever bypassed.
 */
export async function moverCard(
  clienteId: string,
  novaEtapa: EtapaKey,
  novaPosicao: number
): Promise<MoverCardResult> {
  const supabase = await createClient()

  const { data: cliente, error: fetchError } = await supabase
    .from("clientes")
    .select("status_acompanhamento")
    .eq("id", clienteId)
    .single()

  if (fetchError || !cliente) {
    return {
      error: {
        code: "cliente_nao_encontrado",
        message: "Não foi possível encontrar este cliente.",
      },
    }
  }

  if (
    cliente.status_acompanhamento === "ganho" &&
    novaEtapa !== "primeira_venda"
  ) {
    return {
      error: {
        code: "ganho_travado",
        message:
          'Este cliente já foi marcado como ganho — não é possível movê-lo para outra etapa.',
      },
    }
  }

  const { error } = await supabase.rpc("mover_card_funil", {
    p_cliente_id: clienteId,
    p_nova_etapa: novaEtapa,
    p_nova_posicao: novaPosicao,
  })

  if (error) {
    return {
      error: {
        code: "mover_falhou",
        message: "Não foi possível mover o card. Tente novamente.",
      },
    }
  }

  revalidatePath("/clientes")
  return { data: true }
}

export type MarcarStatusErrorCode =
  | "cliente_nao_encontrado"
  | "ganho_travado"
  | "motivo_obrigatorio"
  | "frequencia_obrigatoria"
  | "cnpj_obrigatorio"
  | "ficha_incompleta"
  | "encerramento_travado"
  | "mover_falhou"

export type MarcarStatusResult =
  | { data: true; error?: undefined }
  | { data?: undefined; error: { code: MarcarStatusErrorCode; message: string } }

/**
 * Sets a cliente's status_acompanhamento (FUN-04) — "em andamento" / "perdido"
 * (requires motivoPerdaId, FUN-06) / "ganho" (only from ETAPA_FINAL, FUN-05).
 * Like moverCard, this ALWAYS routes through the `mover_card_funil` RPC
 * (never a raw `.update()` on clientes) so the 02-01 CHECK constraints stay
 * the real backstop — the pre-checks below only produce a friendlier error
 * code/message than letting the DB constraint throw. The RPC is called with
 * the card's CURRENT etapa (a status-only change never moves the card
 * between columns), so the AFTER UPDATE trigger writes exactly one
 * historico row for the status change (FUN-10) — this action never inserts
 * into `historico` itself (T-02-25).
 *
 * CNPJ-01/CNPJ-02 (18-02): a quinta chamada opcional carrega o CNPJ digitado
 * no diálogo de ganho. `status_acompanhamento` entra no mesmo `select` de
 * `etapa` acima só para esta pré-checagem saber se a chamada é uma
 * TRANSIÇÃO para ganho (cliente ainda não é ganho) ou uma reafirmação num
 * cliente que já é ganho — é a mesma condição do guard do RPC (18-01), para
 * a tela nunca cobrar CNPJ de quem já é ganho (grandfathering).
 *
 * GANHO-01/GANHO-02 (23-02): mesma relação cortesia/backstop do CNPJ acima,
 * agora para razão social e endereço completo. O guard REAL é o de
 * `mover_card_funil` (migration 0025, plano 23-01) — sem esta pré-checagem
 * a exceção do Postgres cairia crua no "Não foi possível salvar as
 * alterações. Tente novamente." abaixo, e o vendedor não descobriria qual
 * campo falta. `lib/funil/fichaParaGanho.ts` é a autoridade única dessa
 * regra do lado TypeScript e precisa concordar campo por campo com o guard
 * do banco — ver o cabeçalho daquele módulo.
 *
 * Fase 29 (D-04/D-10/D-11/D-12, migration 0036): encerrar só é possível a
 * partir de "ganho" e sempre com motivo (`motivoEncerramentoId`, 6º
 * parâmetro) — mesma relação cortesia/backstop das pré-checagens acima,
 * backstop real nas CHECKs `chk_encerrado_exige_motivo`/
 * `chk_encerrado_somente_etapa_final` e no guard novo da RPC. A frequência
 * agora usa o valor EFETIVO (parâmetro OU o já gravado no cliente) tanto na
 * pré-checagem quanto no parâmetro da RPC — sem isso, "Reativar" de um
 * toque (marcarStatus(id, "ganho") sem frequência) falharia sempre, mesmo
 * para quem já tem frequência gravada (Pitfall 1 da pesquisa). Na
 * reativação (status atual "encerrado") sem frequência gravada, a
 * pré-checagem NÃO bloqueia — o cliente volta como "ganho sem frequência"
 * (mesmo estado de todo cliente vindo de "Importar Clientes Ativos",
 * migration 0027), e a RPC aceita isso só quando o status atual é
 * "encerrado" (29-01, conflitos_resolvidos 1). As pré-checagens de CNPJ e
 * de ficha incompleta abaixo continuam valendo na reativação sem mudança —
 * "encerrado" é diferente de "ganho" nas condições delas (D-11). No
 * sucesso, além de "/clientes" revalida "/agenda": encerrar/reativar tira/
 * põe o cliente na Agenda e muda o selo do menu, que o layout calcula no
 * servidor (D-12, critério 2).
 */
export async function marcarStatus(
  clienteId: string,
  novoStatus: StatusAcompanhamento,
  motivoPerdaId?: string,
  frequenciaVisita?: FrequenciaVisita,
  cnpj?: string,
  motivoEncerramentoId?: string
): Promise<MarcarStatusResult> {
  const supabase = await createClient()

  const { data: cliente, error: fetchError } = await supabase
    .from("clientes")
    .select(
      "etapa, status_acompanhamento, cnpj, razao_social, cep, rua, numero, cidade, estado, frequencia_visita"
    )
    .eq("id", clienteId)
    .single()

  if (fetchError || !cliente) {
    return {
      error: {
        code: "cliente_nao_encontrado",
        message: "Não foi possível encontrar este cliente.",
      },
    }
  }

  if (novoStatus === "ganho" && cliente.etapa !== ETAPA_FINAL) {
    return {
      error: {
        code: "ganho_travado",
        message:
          'Só é possível marcar como ganho na etapa "Aguardando primeiro Pedido".',
      },
    }
  }

  if (novoStatus === "perdido" && !motivoPerdaId) {
    return {
      error: {
        code: "motivo_obrigatorio",
        message: "Selecione o motivo da perda antes de salvar.",
      },
    }
  }

  // Guards novos de encerrar (D-04/ENCR-02), mesma relação cortesia/
  // backstop do resto deste arquivo — o backstop real são as CHECKs
  // chk_encerrado_somente_etapa_final/chk_encerrado_exige_motivo e o guard
  // novo dentro da RPC (migration 0036).
  if (
    novoStatus === "encerrado" &&
    cliente.status_acompanhamento !== "ganho" &&
    cliente.status_acompanhamento !== "encerrado"
  ) {
    return {
      error: {
        code: "encerramento_travado",
        message: 'Só é possível encerrar um cliente que já está como "Ganho".',
      },
    }
  }

  if (novoStatus === "encerrado" && !motivoEncerramentoId) {
    return {
      error: {
        code: "motivo_obrigatorio",
        message: "Selecione o motivo do encerramento antes de salvar.",
      },
    }
  }

  // Frequência EFETIVA (D-10, Pitfall 1): parâmetro (revalidado pelo type
  // guard) SENÃO a já gravada no cliente (também revalidada — nunca confiar
  // cegamente num valor vindo do banco). Mesmo padrão do `cnpjEfetivo`
  // abaixo: não bloquear aqui o que a RPC aceitaria. `reativacao` é a
  // mesma condição do guard novo da RPC — só ela dispensa a frequência
  // quando não há nenhuma gravada, restaurando o cliente como "ganho sem
  // frequência" (estado normal de quem veio da importação de Ativos,
  // migration 0027) em vez de travar um "Reativar" que não teria como ser
  // resolvido (a ficha de um cliente encerrado não abre em lugar nenhum).
  const frequenciaGravada = isFrequenciaVisita(cliente.frequencia_visita)
    ? cliente.frequencia_visita
    : null
  const frequenciaEfetiva = isFrequenciaVisita(frequenciaVisita)
    ? frequenciaVisita
    : frequenciaGravada
  const reativacao =
    novoStatus === "ganho" && cliente.status_acompanhamento === "encerrado"

  // Pré-checagem apenas para uma mensagem mais amigável: o guard REAL é o
  // do RPC `mover_card_funil` (13-01, migration 0013; estendido na 0036),
  // que continua sendo o backstop se este caminho for contornado — mesma
  // relação já documentada acima entre as pré-checagens e as CHECK
  // constraints.
  if (
    novoStatus === "ganho" &&
    frequenciaEfetiva === null &&
    !reativacao
  ) {
    return {
      error: {
        code: "frequencia_obrigatoria",
        message: "Selecione a frequência de visita antes de confirmar.",
      },
    }
  }

  const cnpjEfetivo = (cnpj?.trim() || cliente.cnpj?.trim()) ?? ""

  // Mesma relação cortesia/backstop acima: só reprova aqui quando o CNPJ
  // EFETIVO (parâmetro OU coluna já gravada, ambos aparados) está vazio —
  // nunca só o parâmetro, senão esta pré-checagem bloquearia uma chamada
  // que o RPC (18-01) aceitaria (cliente que já tem CNPJ na ficha e não
  // reenviou o valor). E só na TRANSIÇÃO para ganho: um cliente que já é
  // ganho (grandfathering, CNPJ-02) nunca é cobrado aqui.
  if (
    novoStatus === "ganho" &&
    cliente.status_acompanhamento !== "ganho" &&
    !cnpjEfetivo
  ) {
    return {
      error: {
        code: "cnpj_obrigatorio",
        message: "Informe o CNPJ antes de confirmar.",
      },
    }
  }

  // Mesma relação cortesia/backstop das pré-checagens acima (GANHO-01/
  // GANHO-02, 23-02): o guard REAL é o de `mover_card_funil` (migration
  // 0025). Só reprova aqui na TRANSIÇÃO para ganho (status atual diferente
  // de "ganho" — grandfathering, mesma condição do guard do banco), e só
  // quando a ficha realmente está incompleta.
  if (novoStatus === "ganho" && cliente.status_acompanhamento !== "ganho") {
    const camposFaltando = camposFaltandoParaGanho(cliente)

    if (camposFaltando.length > 0) {
      return {
        error: {
          code: "ficha_incompleta",
          message: mensagemFichaIncompleta(camposFaltando),
        },
      }
    }
  }

  const { error } = await supabase.rpc("mover_card_funil", {
    p_cliente_id: clienteId,
    p_nova_etapa: cliente.etapa,
    p_novo_status: novoStatus,
    p_motivo_perda_id: novoStatus === "perdido" ? motivoPerdaId : null,
    p_frequencia_visita: novoStatus === "ganho" ? frequenciaEfetiva : null,
    p_cnpj: novoStatus === "ganho" ? (cnpj?.trim() || null) : null,
    p_motivo_encerramento_id: novoStatus === "encerrado" ? motivoEncerramentoId : null,
  })

  if (error) {
    return {
      error: {
        code: "mover_falhou",
        message: "Não foi possível salvar as alterações. Tente novamente.",
      },
    }
  }

  // Fase 29 (D-12, critério 2): encerrar/reativar tira/põe o cliente na
  // Agenda (lista, calendário e o selo do menu, calculados no servidor) —
  // revalidar só "/clientes" deixaria essas telas com dado velho até a
  // próxima navegação.
  revalidatePath("/clientes")
  revalidatePath("/agenda")
  return { data: true }
}

export type GetHistoricoResult =
  | { data: HistoricoEntry[]; error?: undefined }
  | { data?: undefined; error: { code: "unauthenticated" } }

/**
 * Thin Server Action wrapper around getHistorico() (T-02-21's pattern) —
 * ClienteDetailSheet is a Client Component and getHistorico() needs
 * next/headers' cookies() via lib/supabase/server.ts's createClient().
 */
export async function getHistoricoAction(
  clienteId: string
): Promise<GetHistoricoResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: { code: "unauthenticated" } }
  }

  return { data: await getHistorico(clienteId) }
}

export type GetDiarioResult =
  | { data: DiarioEntry[]; error?: undefined }
  | { data?: undefined; error: { code: "unauthenticated" } }

/**
 * Thin Server Action wrapper around getDiario() (DIAR-01) — mesmo molde
 * literal de getHistoricoAction acima: checa usuário autenticado e senão
 * devolve o resultado da consulta. Nenhuma checagem de papel — a regra de
 * leitura da trilha de auditoria (migration 0002) é a fronteira real.
 */
export async function getDiarioAction(
  clienteId: string
): Promise<GetDiarioResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: { code: "unauthenticated" } }
  }

  return { data: await getDiario(clienteId) }
}

export type GetMotivosPerdaResult =
  | { data: LookupOption[]; error?: undefined }
  | { data?: undefined; error: { code: "unauthenticated" } }

/** Server Action wrapper around getMotivosPerdaAtivos(), for
 * PerdaMotivoDialog's required "Motivo da perda" Select (FUN-06). */
export async function getMotivosPerda(): Promise<GetMotivosPerdaResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: { code: "unauthenticated" } }
  }

  return { data: await getMotivosPerdaAtivos() }
}
