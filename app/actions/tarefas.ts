"use server"

import { revalidatePath } from "next/cache"

import { createClient } from "@/lib/supabase/server"
import {
  adicionarTarefaSchema,
  atualizarDataTarefaSchema,
} from "@/lib/validations/tarefa"
import {
  getTarefas,
  getTiposTarefaAtivos,
  type LookupOption,
  type Tarefa,
} from "@/lib/supabase/queries/clientes"

export type TarefaErrorCode = "nao_encontrada" | "generic"

export type TarefaResult =
  | { data: { id: string }; error?: undefined }
  | { data?: undefined; error: { code: TarefaErrorCode } }

/**
 * Appends a tarefa to a cliente's checklist (FUN-08). RLS on `tarefas` (the
 * parent-cliente EXISTS gate from 02-01) is the real authorization boundary
 * — a Vendedor attempting this on a non-owned clienteId gets 0 rows
 * inserted and this returns a generic error, never a distinguishing
 * "forbidden" code (same non-revealing posture as the rest of this phase).
 *
 * Fase 34 (D-05): o formato dos ids (uuid) e da data (AAAA-MM-DD) é conferido
 * ANTES de ir ao banco; entrada malformada devolve o código fixo "generic",
 * sem repetir o que foi enviado. Data vazia/null/ausente continua
 * significando "sem data". A autorização segue só na RLS.
 */
export async function adicionarTarefa(
  clienteId: string,
  tipoTarefaId: string,
  dataConclusao?: string | null
): Promise<TarefaResult> {
  const parsed = adicionarTarefaSchema.safeParse({
    clienteId,
    tipoTarefaId,
    dataConclusao: dataConclusao || null,
  })
  if (!parsed.success) {
    return { error: { code: "generic" } }
  }

  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tarefas")
    .insert({
      cliente_id: parsed.data.clienteId,
      tipo_tarefa_id: parsed.data.tipoTarefaId,
      data_conclusao: parsed.data.dataConclusao,
    })
    .select("id")
    .single()

  if (error || !data) {
    return { error: { code: "generic" } }
  }

  revalidatePath("/clientes")
  // A Agenda agora mostra as tarefas com data (quick 261103-j1v).
  revalidatePath("/agenda-2")
  return { data: { id: data.id } }
}

/**
 * Flips a tarefa's concluida flag (FUN-08). Completing a task
 * (false -> true) is what the 02-01 `trg_tarefas_before_update_historico`
 * trigger watches for — it stamps concluida_em and writes exactly one
 * historico row (FUN-10); this action never inserts into `historico`
 * itself (T-02-25). RLS-gated via the parent cliente (T-02-24) — a
 * Vendedor toggling another vendedor's tarefa affects 0 rows.
 */
export async function toggleTarefa(
  tarefaId: string,
  concluida: boolean
): Promise<TarefaResult> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tarefas")
    .update({ concluida })
    .eq("id", tarefaId)
    .select("id")
    .maybeSingle()

  if (error) {
    return { error: { code: "generic" } }
  }
  if (!data) {
    return { error: { code: "nao_encontrada" } }
  }

  revalidatePath("/clientes")
  // A Agenda agora mostra as tarefas com data (quick 261103-j1v).
  revalidatePath("/agenda-2")
  return { data: { id: data.id } }
}

/**
 * Updates an existing tarefa's data_conclusao (FUN-08's per-row
 * Calendar-in-Popover date picker — the UI-SPEC calls for every row's due
 * date to be editable in place, not only settable at creation time). Same
 * RLS-gated posture as toggleTarefa/removerTarefa above.
 *
 * Fase 34 (D-01): chamada também pelo botão "Definir data" da Agenda. O
 * formato do id (uuid) e da data (AAAA-MM-DD ou null = voltar a "sem data") é
 * conferido ANTES de ir ao banco; entrada malformada devolve o código fixo
 * "generic", sem repetir o que foi enviado. Id de tarefa alheia passa pela
 * validação e a RLS devolve 0 linhas ("nao_encontrada").
 */
export async function atualizarDataTarefa(
  tarefaId: string,
  dataConclusao: string | null
): Promise<TarefaResult> {
  const parsed = atualizarDataTarefaSchema.safeParse({
    tarefaId,
    dataConclusao,
  })
  if (!parsed.success) {
    return { error: { code: "generic" } }
  }

  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tarefas")
    .update({ data_conclusao: parsed.data.dataConclusao })
    .eq("id", parsed.data.tarefaId)
    .select("id")
    .maybeSingle()

  if (error) {
    return { error: { code: "generic" } }
  }
  if (!data) {
    return { error: { code: "nao_encontrada" } }
  }

  revalidatePath("/clientes")
  // A Agenda agora mostra as tarefas com data (quick 261103-j1v).
  revalidatePath("/agenda-2")
  return { data: { id: data.id } }
}

/** Removes a tarefa (FUN-08's ghost delete icon). Same RLS-gated posture as
 * toggleTarefa above. */
export async function removerTarefa(tarefaId: string): Promise<TarefaResult> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("tarefas")
    .delete()
    .eq("id", tarefaId)
    .select("id")
    .maybeSingle()

  if (error) {
    return { error: { code: "generic" } }
  }
  if (!data) {
    return { error: { code: "nao_encontrada" } }
  }

  revalidatePath("/clientes")
  // A Agenda agora mostra as tarefas com data (quick 261103-j1v).
  revalidatePath("/agenda-2")
  return { data: { id: data.id } }
}

export type GetTarefasResult =
  | { data: Tarefa[]; error?: undefined }
  | { data?: undefined; error: { code: "unauthenticated" } }

/**
 * Thin Server Action wrapper around getTarefas() (T-02-21's pattern) —
 * ClienteDetailSheet is a Client Component and getTarefas() needs
 * next/headers' cookies() via lib/supabase/server.ts's createClient().
 */
export async function getTarefasAction(
  clienteId: string
): Promise<GetTarefasResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: { code: "unauthenticated" } }
  }

  return { data: await getTarefas(clienteId) }
}

export type GetTiposTarefaResult =
  | { data: LookupOption[]; error?: undefined }
  | { data?: undefined; error: { code: "unauthenticated" } }

/** Server Action wrapper around getTiposTarefaAtivos(), for the
 * "+ Adicionar tarefa" tipo Select (FUN-08). */
export async function getTiposTarefa(): Promise<GetTiposTarefaResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: { code: "unauthenticated" } }
  }

  return { data: await getTiposTarefaAtivos() }
}
