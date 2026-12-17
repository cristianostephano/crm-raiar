/**
 * Regra pura da sugestão "quer marcar uma tarefa com data?" (Fase 34, D-05).
 *
 * Só decide se a janela de sugestão abre DEPOIS de um movimento de cartão que
 * já deu certo. Vale igual para vendedor e Supervisor (D-07, decisão do dono
 * em 2026-12-15): o Supervisor também recebe a sugestão, sem exceção por papel.
 * Por isso o movimento só tem origem e destino — a regra não recebe nem
 * consulta quem moveu. A tarefa criada pela janela cai na Agenda do vendedor
 * responsável pelo cliente, e a permissão de criar continua sendo da RLS da
 * tabela de tarefas.
 *
 * Não cria nada, não chama servidor e não mexe em `mover_card_funil`.
 */

import { ETAPA_FINAL, type EtapaKey } from "@/lib/funil/etapas"

/**
 * D-08 (decisão do dono em 2026-12-15): ao entrar em "Aguardando primeiro Pedido" a
 * sugestão NÃO aparece — ali começa o fluxo de ganho, e as visitas de clientes
 * ganhos ficam fora da Agenda (D-03).
 */
export const SUGERIR_TAREFA_NA_ETAPA_FINAL = false

export type MovimentoCartao = { origem: EtapaKey; destino: EtapaKey }

export type RegrasSugestaoTarefa = { naEtapaFinal: boolean }

export function deveSugerirTarefa(
  movimento: MovimentoCartao,
  regras: RegrasSugestaoTarefa = { naEtapaFinal: SUGERIR_TAREFA_NA_ETAPA_FINAL },
): boolean {
  // Ficou na mesma coluna: só reordenou, não mudou de etapa.
  if (movimento.origem === movimento.destino) return false
  // D-08: entrar na etapa final não sugere (a constante é a única chave).
  if (movimento.destino === ETAPA_FINAL && !regras.naEtapaFinal) return false
  return true
}
