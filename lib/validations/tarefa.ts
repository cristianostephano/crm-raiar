import { format, isValid, parseISO } from "date-fns"
import { z } from "zod"

/**
 * Validação de FORMATO das Server Actions de tarefa (Fase 34): `atualizarDataTarefa`
 * (botão "Definir data" da Agenda, D-01) e `adicionarTarefa` (sugestão de
 * tarefa ao mover o cartão, D-05). Server Action é endpoint público — qualquer
 * usuário logado pode chamá-la com qualquer argumento —, então o formato é
 * conferido ANTES de ir ao banco.
 *
 * Autorização continua SÓ na RLS: estes schemas não dizem quem pode mexer em
 * qual tarefa/cliente, só que o identificador é um uuid e a data é uma data de
 * calendário AAAA-MM-DD. Um id de outro vendedor passa por aqui e o banco
 * devolve 0 linhas.
 *
 * Privacidade (LGPD): as mensagens são fixas e nunca interpolam o valor
 * recebido; quem usa o schema também nunca devolve à tela os detalhes do zod.
 *
 * Arquivo puro (sem `next/*`, sem cliente de banco): o arquivo das Server
 * Actions ("use server") só pode exportar funções async, por isso os schemas
 * moram aqui.
 */

/** Mesma escolha de `agenda2ItemIdSchema`: os ids do banco são gen_random_uuid(). */
export const tarefaUuidSchema = z.uuid()

const FORMATO_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * Cópia deliberada das três checagens de `ehDataValida` de
 * lib/validations/agenda2.ts (precedente "sibling module"): não se edita o
 * schema da Agenda 2 para esta fase. Confere (1) o formato AAAA-MM-DD, (2)
 * que `parseISO` monta uma data de calendário válida (recusa 2026-02-30) e
 * (3) que formatar de volta devolve exatamente o mesmo texto.
 */
export function ehDataIsoValida(valor: string): boolean {
  if (!FORMATO_DATA_ISO.test(valor)) return false

  const data = parseISO(valor)
  if (!isValid(data)) return false

  return format(data, "yyyy-MM-dd") === valor
}

/** Mensagem fixa — nunca interpolar o valor recebido. */
export const dataConclusaoTarefaSchema = z
  .string()
  .refine(ehDataIsoValida, { message: "Data inválida." })

export const adicionarTarefaSchema = z.object({
  clienteId: tarefaUuidSchema,
  tipoTarefaId: tarefaUuidSchema,
  dataConclusao: dataConclusaoTarefaSchema.nullable(),
})

export const atualizarDataTarefaSchema = z.object({
  tarefaId: tarefaUuidSchema,
  dataConclusao: dataConclusaoTarefaSchema.nullable(),
})
