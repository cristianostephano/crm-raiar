"use client"

import { format } from "date-fns"
import { useEffect, useState } from "react"

import { adicionarTarefa, getTiposTarefa } from "@/app/actions/tarefas"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { LookupOption } from "@/lib/supabase/queries/clientes"

const TITULO = "Quer marcar uma tarefa com data?"
const MSG_SALVAR_FALHOU = "Não foi possível marcar a tarefa. Tente novamente."
const MSG_TIPOS_FALHARAM = "Não foi possível carregar os tipos de tarefa."

type EstadoTipos =
  | { status: "carregando" }
  | { status: "erro" }
  | { status: "pronto"; lista: LookupOption[] }

/**
 * Janela da sugestão "Quer marcar uma tarefa com data?" (Fase 34, D-05).
 *
 * Aparece só depois de um movimento de cartão confirmado, para vendedor ou
 * Supervisor (D-07); não bloqueia nem desfaz o movimento. Só grava com o clique
 * em "Marcar tarefa" (data obrigatória); "Agora não" e fechar a janela não
 * criam nada. Aceita qualquer tipo de tarefa ativo (D-04: "Reunião" não existe
 * nos tipos iniciais e é criado pelo dono em Configurações, sem código e sem
 * migration). Sem campo de texto livre (LGPD): só tipo e data. A permissão de
 * criar continua na RLS da tabela de tarefas.
 */
export function SugerirTarefaDialog({
  open,
  onOpenChange,
  clienteId,
  nomeCliente,
  etapaLabel,
  onCriada,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  clienteId: string | null
  nomeCliente: string
  etapaLabel: string
  onCriada?: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {/* O estado interno vive no corpo, remontado via `key` a cada abertura
         * ou troca de cliente — nada de uma tentativa anterior sobrevive, sem
         * precisar de efeito de limpeza. */}
        {open && clienteId !== null ? (
          <SugerirTarefaDialogCorpo
            key={`${open}-${clienteId}`}
            clienteId={clienteId}
            nomeCliente={nomeCliente}
            etapaLabel={etapaLabel}
            onOpenChange={onOpenChange}
            onCriada={onCriada}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function SugerirTarefaDialogCorpo({
  clienteId,
  nomeCliente,
  etapaLabel,
  onOpenChange,
  onCriada,
}: {
  clienteId: string
  nomeCliente: string
  etapaLabel: string
  onOpenChange: (open: boolean) => void
  onCriada?: () => void
}) {
  const [tipos, setTipos] = useState<EstadoTipos>({ status: "carregando" })
  const [tipoId, setTipoId] = useState("")
  const [data, setData] = useState<Date | undefined>(undefined)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    getTiposTarefa()
      .then((resultado) => {
        if (cancelado) return
        if (resultado.error) {
          setTipos({ status: "erro" })
          return
        }
        setTipos({ status: "pronto", lista: resultado.data })
      })
      .catch(() => {
        if (!cancelado) setTipos({ status: "erro" })
      })
    return () => {
      cancelado = true
    }
  }, [])

  const itens =
    tipos.status === "pronto"
      ? tipos.lista.map((tipo) => ({ value: tipo.id, label: tipo.nome }))
      : []

  async function handleMarcar() {
    if (!tipoId || !data || salvando) return
    setSalvando(true)
    setErro(null)

    try {
      const resultado = await adicionarTarefa(clienteId, tipoId, format(data, "yyyy-MM-dd"))
      if (resultado.error) {
        setErro(MSG_SALVAR_FALHOU)
        setSalvando(false)
        return
      }
      setSalvando(false)
      onCriada?.()
      onOpenChange(false)
    } catch {
      setErro(MSG_SALVAR_FALHOU)
      setSalvando(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{TITULO}</DialogTitle>
        <DialogDescription>
          {`Você moveu ${nomeCliente} para "${etapaLabel}". Se quiser, escolha o tipo e a data da próxima tarefa — ela aparece na Agenda. Se clicar em "Agora não", nada é criado.`}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sugerir-tarefa-tipo">Tipo de tarefa</Label>
        <Select
          value={tipoId}
          onValueChange={(valor) => setTipoId(valor ?? "")}
          items={itens}
        >
          <SelectTrigger id="sugerir-tarefa-tipo" className="w-full">
            <SelectValue placeholder="Selecione o tipo" />
          </SelectTrigger>
          <SelectContent>
            {tipos.status === "pronto"
              ? tipos.lista.map((tipo) => (
                  <SelectItem key={tipo.id} value={tipo.id}>
                    {tipo.nome}
                  </SelectItem>
                ))
              : null}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label>Data da tarefa</Label>
        <Popover>
          <PopoverTrigger
            type="button"
            className="w-fit rounded-lg border border-input px-2.5 py-1.5 text-left text-sm"
          >
            {data ? format(data, "dd/MM/yyyy") : "Selecionar data"}
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0">
            <Calendar mode="single" selected={data} onSelect={setData} />
          </PopoverContent>
        </Popover>
      </div>

      {tipos.status === "erro" ? (
        <p role="alert" className="text-sm text-destructive">
          {MSG_TIPOS_FALHARAM}
        </p>
      ) : null}
      {erro ? (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
          Agora não
        </Button>
        <Button
          type="button"
          disabled={!tipoId || !data || salvando || tipos.status !== "pronto"}
          onClick={handleMarcar}
        >
          {salvando ? "Marcando..." : "Marcar tarefa"}
        </Button>
      </DialogFooter>
    </>
  )
}
