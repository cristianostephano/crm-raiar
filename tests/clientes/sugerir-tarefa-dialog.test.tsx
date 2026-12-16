// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { format } from "date-fns"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/actions/tarefas", () => ({
  adicionarTarefa: vi.fn(),
  getTiposTarefa: vi.fn(),
}))

import { adicionarTarefa, getTiposTarefa } from "@/app/actions/tarefas"
import { SugerirTarefaDialog } from "@/components/clientes/SugerirTarefaDialog"

const mockedAdicionar = vi.mocked(adicionarTarefa)
const mockedTipos = vi.mocked(getTiposTarefa)

// Dados 100% inventados.
const TIPOS = [
  { id: "tipo-visitar-inventado", nome: "Visitar" },
  { id: "tipo-mensagem-inventado", nome: "Mandar mensagem" },
  { id: "tipo-reuniao-inventado", nome: "Reunião" },
]

const CLIENTE_ID = "cliente-inventado-1"

/** Mesmo seletor do calendário usado em tests/agenda2/agenda2-item-form.test.tsx. */
function seletorDoDia(data: Date): string {
  return `[data-day="${data.toLocaleDateString()}"]`
}

function selecionarDataNoCalendario(gatilhoTexto: string, data: Date) {
  fireEvent.click(screen.getByText(gatilhoTexto))
  const botaoDoDia = document.querySelector(seletorDoDia(data))
  if (!botaoDoDia) {
    throw new Error("Botão do dia não encontrado no calendário aberto.")
  }
  fireEvent.click(botaoDoDia)
}

async function renderDialog() {
  const onOpenChange = vi.fn()
  const onCriada = vi.fn()
  render(
    <SugerirTarefaDialog
      open
      onOpenChange={onOpenChange}
      clienteId={CLIENTE_ID}
      nomeCliente="Padaria Inventada"
      etapaLabel="Aguardando feedback da reunião"
      onCriada={onCriada}
    />,
  )
  // Espera os tipos carregarem (o combobox só tem opções depois disso).
  await waitFor(() => expect(mockedTipos).toHaveBeenCalledTimes(1))
  await waitFor(() =>
    expect(screen.getByRole("combobox", { name: "Tipo de tarefa" })).toBeInTheDocument(),
  )
  return { onOpenChange, onCriada }
}

async function escolherTipo(nome: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Tipo de tarefa" }))
  const opcao = await screen.findByRole("option", { name: nome })
  // Mesmo precedente do Select da Agenda2: pointerDown + click na opção.
  fireEvent.pointerDown(opcao)
  fireEvent.click(opcao)
}

beforeEach(() => {
  vi.clearAllMocks()
  mockedTipos.mockResolvedValue({ data: TIPOS })
  mockedAdicionar.mockResolvedValue({ data: { id: "tarefa-inventada-1" } })
})

describe("SugerirTarefaDialog (D-05, D-04)", () => {
  it("abre: mostra título, texto com cliente e etapa, carrega tipos e não cria nada", async () => {
    await renderDialog()

    expect(screen.getByText("Quer marcar uma tarefa com data?")).toBeInTheDocument()
    expect(screen.getByText(/Padaria Inventada/)).toBeInTheDocument()
    expect(screen.getByText(/Aguardando feedback da reunião/)).toBeInTheDocument()
    expect(mockedTipos).toHaveBeenCalledTimes(1)
    expect(screen.getByRole("button", { name: "Marcar tarefa" })).toBeDisabled()
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it("agora-nao: clicar em 'Agora não' fecha e nunca cria tarefa", async () => {
    const { onOpenChange, onCriada } = await renderDialog()

    fireEvent.click(screen.getByRole("button", { name: "Agora não" }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onCriada).not.toHaveBeenCalled()
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it("esc: a tecla Escape fecha e nunca cria tarefa", async () => {
    const { onOpenChange } = await renderDialog()

    const dialogo = screen.getByRole("dialog")
    await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true))
    fireEvent.keyDown(document.activeElement ?? dialogo, { key: "Escape", code: "Escape" })

    // O Dialog da base-ui chama onOpenChange(false, detalhes): confere só o 1º argumento.
    await waitFor(() => expect(onOpenChange.mock.calls.some((chamada) => chamada[0] === false)).toBe(true))
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it("so-tipo / so-data: sem os dois, 'Marcar tarefa' continua desabilitado", async () => {
    await renderDialog()

    await escolherTipo("Reunião")
    expect(screen.getByRole("button", { name: "Marcar tarefa" })).toBeDisabled()
  })

  it("so-data: apenas a data escolhida não habilita 'Marcar tarefa'", async () => {
    await renderDialog()

    selecionarDataNoCalendario("Selecionar data", new Date())
    expect(screen.getByRole("button", { name: "Marcar tarefa" })).toBeDisabled()
  })

  it("marcar: com tipo e data, chama adicionarTarefa uma vez com AAAA-MM-DD, depois onCriada e fecha", async () => {
    const { onOpenChange, onCriada } = await renderDialog()
    const hoje = new Date()

    await escolherTipo("Reunião")
    selecionarDataNoCalendario("Selecionar data", hoje)

    const marcar = screen.getByRole("button", { name: "Marcar tarefa" })
    await waitFor(() => expect(marcar).not.toBeDisabled())
    fireEvent.click(marcar)

    await waitFor(() => expect(onCriada).toHaveBeenCalledTimes(1))
    expect(mockedAdicionar).toHaveBeenCalledTimes(1)
    expect(mockedAdicionar).toHaveBeenCalledWith(
      CLIENTE_ID,
      "tipo-reuniao-inventado",
      format(hoje, "yyyy-MM-dd"),
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("duplo-clique: enquanto salva o botão fica desabilitado e não há segunda chamada", async () => {
    mockedAdicionar.mockReturnValue(new Promise(() => {})) // nunca resolve
    await renderDialog()

    await escolherTipo("Visitar")
    selecionarDataNoCalendario("Selecionar data", new Date())

    const marcar = screen.getByRole("button", { name: "Marcar tarefa" })
    await waitFor(() => expect(marcar).not.toBeDisabled())
    fireEvent.click(marcar)

    const marcando = await screen.findByRole("button", { name: "Marcando..." })
    expect(marcando).toBeDisabled()
    fireEvent.click(marcando)

    expect(mockedAdicionar).toHaveBeenCalledTimes(1)
  })

  it("erro-salvar: mostra mensagem fixa, mantém aberta e não chama onCriada", async () => {
    mockedAdicionar.mockResolvedValue({ error: { code: "generic" } })
    const { onOpenChange, onCriada } = await renderDialog()

    await escolherTipo("Visitar")
    selecionarDataNoCalendario("Selecionar data", new Date())
    const marcar = screen.getByRole("button", { name: "Marcar tarefa" })
    await waitFor(() => expect(marcar).not.toBeDisabled())
    fireEvent.click(marcar)

    const alerta = await screen.findByRole("alert")
    expect(alerta).toHaveTextContent("Não foi possível marcar a tarefa. Tente novamente.")
    expect(onCriada).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("erro-tipos: mostra mensagem fixa, trava 'Marcar tarefa' e 'Agora não' continua funcionando", async () => {
    mockedTipos.mockResolvedValue({ error: { code: "unauthenticated" } })
    const onOpenChange = vi.fn()
    render(
      <SugerirTarefaDialog
        open
        onOpenChange={onOpenChange}
        clienteId={CLIENTE_ID}
        nomeCliente="Padaria Inventada"
        etapaLabel="Aguardando feedback da reunião"
      />,
    )

    const alerta = await screen.findByRole("alert")
    expect(alerta).toHaveTextContent("Não foi possível carregar os tipos de tarefa.")
    expect(screen.getByRole("button", { name: "Marcar tarefa" })).toBeDisabled()

    fireEvent.click(screen.getByRole("button", { name: "Agora não" }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it("qualquer-tipo (D-04): as opções são exatamente os nomes devolvidos por getTiposTarefa", async () => {
    await renderDialog()

    fireEvent.click(screen.getByRole("combobox", { name: "Tipo de tarefa" }))
    const opcoes = await screen.findAllByRole("option")
    expect(opcoes.map((opcao) => opcao.textContent)).toEqual([
      "Visitar",
      "Mandar mensagem",
      "Reunião",
    ])
  })

  it("sem-texto-livre: o diálogo não tem textarea nem input de texto", async () => {
    await renderDialog()

    const dialogo = screen.getByRole("dialog")
    expect(dialogo.querySelector("textarea")).toBeNull()
    expect(dialogo.querySelector('input[type="text"]')).toBeNull()
  })
})
