// @vitest-environment jsdom
import { addDays, format } from "date-fns"
import { fireEvent, render, screen, within } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Agenda2List } from "@/components/agenda2/Agenda2List"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { Agenda2Item } from "@/lib/agenda2/itens"

vi.mock("@/app/actions/agenda2", () => ({
  getAgenda2Action: vi.fn(),
  criarAgenda2Item: vi.fn(),
  atualizarAgenda2Item: vi.fn(),
  apagarAgenda2Item: vi.fn(),
  concluirAgenda2Item: vi.fn(),
  desmarcarAgenda2Item: vi.fn(),
  getAgenda2PeriodoAction: vi.fn(),
}))

// Quick 261103-j1v: dublês acrescentados DE PROPÓSITO (nenhuma asserção antiga
// muda) — a ação da ficha que a Agenda passa a chamar para tarefas e a ficha
// do cliente (molde de tests/funil/ganhos-list.test.tsx).
vi.mock("@/app/actions/tarefas", () => ({
  toggleTarefa: vi.fn(),
  atualizarDataTarefa: vi.fn(),
}))

type FichaProps = {
  clienteId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
  isSupervisor: boolean
  currentUserId?: string
  categoriaOptions: { id: string; nome: string }[]
  produtoOptions: { id: string; nome: string }[]
  vendedorOptions: { id: string; nome: string }[]
  onSaved: (values: Record<string, unknown>) => void
  onDeleted: (id: string) => void
  onStatusChanged?: (status: string) => void
}

const { fichaState } = vi.hoisted(() => ({
  fichaState: { props: null as null | FichaProps },
}))

vi.mock("@/components/clientes/ClienteDetailSheet", () => ({
  ClienteDetailSheet: (props: FichaProps) => {
    fichaState.props = props
    if (!props.open) return null
    return (
      <div data-testid="ficha-dublada">
        <span>{`ficha-aberta:${props.clienteId}`}</span>
        <button type="button" onClick={() => props.onOpenChange(false)}>
          ficha-fechar
        </button>
        <button type="button" onClick={() => props.onSaved({})}>
          ficha-salvar
        </button>
        <button type="button" onClick={() => props.onDeleted(props.clienteId ?? "")}>
          ficha-apagar
        </button>
        <button type="button" onClick={() => props.onStatusChanged?.("encerrado")}>
          ficha-encerrar
        </button>
      </div>
    )
  },
}))

import { atualizarDataTarefa, toggleTarefa } from "@/app/actions/tarefas"
import {
  apagarAgenda2Item,
  atualizarAgenda2Item,
  concluirAgenda2Item,
  criarAgenda2Item,
  desmarcarAgenda2Item,
  getAgenda2Action,
  getAgenda2PeriodoAction,
} from "@/app/actions/agenda2"
import type { GetAgenda2Result } from "@/app/actions/agenda2"

const mockedGet = vi.mocked(getAgenda2Action)
const mockedConcluir = vi.mocked(concluirAgenda2Item)
const mockedDesmarcar = vi.mocked(desmarcarAgenda2Item)
const mockedApagar = vi.mocked(apagarAgenda2Item)
const mockedPeriodo = vi.mocked(getAgenda2PeriodoAction)
const mockedAtualizar = vi.mocked(atualizarAgenda2Item)

/** Datas relativas ao relógio real do teste (nunca literais fixas) — mesmo
 * precedente de tests/agenda/agenda-list.test.tsx. */
function dataRelativa(dias: number): string {
  return format(addDays(new Date(), dias), "yyyy-MM-dd")
}

function hoje(): string {
  return new Date().toISOString()
}

function antes(): string {
  return addDays(new Date(), -2).toISOString()
}

let nextId = 0
function buildItem(partial: Partial<Agenda2Item> = {}): Agenda2Item {
  nextId += 1
  return {
    id: `item-${nextId}`,
    nomeCliente: `Cliente ${nextId}`,
    bairro: "Centro",
    data: dataRelativa(0),
    concluido: false,
    atualizadoEm: hoje(),
    responsavel: "vendedor-1",
    responsavelNome: "Vendedor Um",
    oQueFazer: null,
    oQueFoiFeito: null,
    ...partial,
  }
}

function renderList(props: Partial<ComponentProps<typeof Agenda2List>> = {}) {
  return render(
    <TooltipProvider>
      <Agenda2List isSupervisor={false} {...props} />
    </TooltipProvider>
  )
}

function deferredResult() {
  let resolve!: (value: GetAgenda2Result) => void
  const promise = new Promise<GetAgenda2Result>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

/** Interação com o Select da Base UI: clicar no combobox, depois
 * pointerDown + click na opção — mesmo precedente de
 * tests/agenda/agenda-list.test.tsx. */
async function selecionarVendedor(nome: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Vendedor" }))
  const opcao = await screen.findByRole("option", { name: nome })
  fireEvent.pointerDown(opcao)
  fireEvent.click(opcao)
}

describe("Agenda2List", () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedConcluir.mockReset()
    mockedDesmarcar.mockReset()
    mockedApagar.mockReset()
    mockedPeriodo.mockReset()
  })

  it("carregando-e-erro: 3 Skeletons enquanto carrega; erro mostra a copy e Tentar novamente recarrega", async () => {
    const { promise, resolve } = deferredResult()
    mockedGet.mockReturnValueOnce(promise)

    const { container } = renderList()

    expect(
      container.querySelectorAll('[data-slot="skeleton"]').length
    ).toBeGreaterThanOrEqual(3)

    resolve({
      error: { code: "fetch_falhou", message: "erro interno qualquer" },
    })

    expect(
      await screen.findByText(
        "Não foi possível carregar sua Agenda. Tente novamente."
      )
    ).toBeInTheDocument()

    mockedGet.mockResolvedValueOnce({ data: [] })
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))

    expect(
      await screen.findByText("Sua Agenda está vazia")
    ).toBeInTheDocument()
    expect(mockedGet).toHaveBeenCalledTimes(2)
  })

  it("titulo: aparece o título Agenda, sem o número", async () => {
    mockedGet.mockResolvedValueOnce({ data: [] })

    renderList()

    expect(
      await screen.findByRole("heading", { level: 1, name: "Agenda" })
    ).toBeInTheDocument()
    expect(screen.queryByText(/Agenda 2/)).toBeNull()
  })

  it("agrupa-secoes (D-01): ontem/hoje/amanhã viram Atrasado (1)/Hoje (1)/Próximos dias (1) nessa ordem", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({ data: dataRelativa(-1) }),
        buildItem({ data: dataRelativa(0) }),
        buildItem({ data: dataRelativa(1) }),
      ],
    })

    renderList()

    const atrasado = await screen.findByText("Atrasado (1)")
    const hojeTitulo = screen.getByText("Hoje (1)")
    const proximos = screen.getByText("Próximos dias (1)")

    expect(
      atrasado.compareDocumentPosition(hojeTitulo) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      hojeTitulo.compareDocumentPosition(proximos) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it("atrasado-destacado (D-02): o cartão do item de ontem tem border-l-red-500", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ nomeCliente: "Padaria Atrasada", data: dataRelativa(-1) })],
    })

    renderList()

    const titulo = await screen.findByText("Padaria Atrasada")
    const card = titulo.closest('[data-slot="card"]')
    expect(card).toHaveClass("border-l-red-500")
  })

  it("ordem-preservada (D-08): dois itens de hoje recebidos como Zeta, Alfa aparecem nessa ordem", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({ nomeCliente: "Zeta" }),
        buildItem({ nomeCliente: "Alfa" }),
      ],
    })

    renderList()

    const zeta = await screen.findByText("Zeta")
    const alfa = screen.getByText("Alfa")

    expect(
      zeta.compareDocumentPosition(alfa) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it("concluido-hoje-riscado (D-04): concluído de hoje aparece em Hoje, riscado, com Desmarcar", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({
          nomeCliente: "Mercado Concluído",
          concluido: true,
          atualizadoEm: hoje(),
        }),
      ],
    })

    renderList()

    await screen.findByText("Hoje (1)")
    const titulo = screen.getByText("Mercado Concluído")
    expect(titulo).toHaveClass("line-through")
    expect(
      screen.getByRole("button", { name: "Desmarcar" })
    ).toBeInTheDocument()
  })

  it("concluido-passado-oculto (correção 7): concluído de ontem alterado antes não aparece", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({
          nomeCliente: "Sumido",
          data: dataRelativa(-1),
          concluido: true,
          atualizadoEm: antes(),
        }),
      ],
    })

    renderList()

    await screen.findByText("Sua Agenda está vazia")
    expect(screen.queryByText("Sumido")).not.toBeInTheDocument()
  })

  it("vazio-vendedor (D-10): leitura vazia mostra o estado vazio com botão Adicionar visita", async () => {
    mockedGet.mockResolvedValueOnce({ data: [] })

    renderList()

    expect(
      await screen.findByText("Sua Agenda está vazia")
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        "Anote aqui quem você vai visitar em cada dia — nome do cliente, bairro e data."
      )
    ).toBeInTheDocument()

    const botoes = screen.getAllByRole("button", { name: "Adicionar visita" })
    expect(botoes.length).toBeGreaterThanOrEqual(1)

    fireEvent.click(botoes[botoes.length - 1])

    expect(await screen.findByLabelText("Nome do cliente")).toBeInTheDocument()
  })

  it("adicionar-pelo-cabecalho: com itens, o botão do cabeçalho abre a janela Adicionar visita", async () => {
    mockedGet.mockResolvedValueOnce({ data: [buildItem()] })

    renderList()

    await screen.findByText("Hoje (1)")
    fireEvent.click(screen.getByRole("button", { name: "Adicionar visita" }))

    expect(await screen.findByLabelText("Nome do cliente")).toBeInTheDocument()
  })

  it("concluir-recarrega (AGD2-05): Concluir no cartão abre a janela; Concluir na janela chama concluirAgenda2Item(id, '') uma vez e recarrega", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ id: "item-padaria", nomeCliente: "Padaria Central" })],
    })
    mockedConcluir.mockResolvedValueOnce({ data: true })
    mockedGet.mockResolvedValueOnce({ data: [] })

    renderList()

    await screen.findByText("Padaria Central")
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Concluir visita")).toBeInTheDocument()
    expect(mockedConcluir).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole("button", { name: "Concluir" }))

    await vi.waitFor(() => {
      expect(mockedConcluir).toHaveBeenCalledTimes(1)
    })
    expect(mockedConcluir).toHaveBeenCalledWith("item-padaria", "")
    await vi.waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(2)
    })
  })

  it("concluir-com-resultado: digitar 'O que foi feito' na janela e confirmar chama concluirAgenda2Item(id, texto)", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ id: "item-resultado", nomeCliente: "Padaria Resultado" })],
    })
    mockedConcluir.mockResolvedValueOnce({ data: true })
    mockedGet.mockResolvedValueOnce({ data: [] })

    renderList()

    await screen.findByText("Padaria Resultado")
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    const dialog = await screen.findByRole("dialog")
    fireEvent.change(within(dialog).getByLabelText("O que foi feito"), {
      target: { value: "Pedido fechado" },
    })
    fireEvent.click(within(dialog).getByRole("button", { name: "Concluir" }))

    await vi.waitFor(() => {
      expect(mockedConcluir).toHaveBeenCalledTimes(1)
    })
    expect(mockedConcluir).toHaveBeenCalledWith("item-resultado", "Pedido fechado")
  })

  it("concluir-cancelar: Cancelar na janela não chama a ação", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ nomeCliente: "Padaria Cancelar" })],
    })

    renderList()

    await screen.findByText("Padaria Cancelar")
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    const dialog = await screen.findByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }))

    expect(mockedConcluir).not.toHaveBeenCalled()
  })

  it("desmarcar-recarrega (D-05): em concluído de hoje, Desmarcar chama desmarcarAgenda2Item e recarrega", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({
          nomeCliente: "Padaria Concluída",
          concluido: true,
          atualizadoEm: hoje(),
        }),
      ],
    })
    mockedDesmarcar.mockResolvedValueOnce({ data: true })
    mockedGet.mockResolvedValueOnce({ data: [] })

    renderList()

    await screen.findByText("Padaria Concluída")
    fireEvent.click(screen.getByRole("button", { name: "Desmarcar" }))

    await vi.waitFor(() => {
      expect(mockedDesmarcar).toHaveBeenCalledTimes(1)
    })
    await vi.waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(2)
    })
  })

  it("apagar-com-confirmacao (AGD2-04): Apagar abre confirmação; confirmar chama a action e recarrega; Cancelar não chama", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ nomeCliente: "Padaria Para Apagar" })],
    })

    renderList()

    await screen.findByText("Padaria Para Apagar")
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }))

    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByText("Apagar item")).toBeInTheDocument()

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }))
    expect(mockedApagar).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Apagar" }))
    mockedApagar.mockResolvedValueOnce({ data: true })
    mockedGet.mockResolvedValueOnce({ data: [] })

    const dialog2 = await screen.findByRole("dialog")
    fireEvent.click(within(dialog2).getByRole("button", { name: "Apagar" }))

    await vi.waitFor(() => {
      expect(mockedApagar).toHaveBeenCalledTimes(1)
    })
    await vi.waitFor(() => {
      expect(mockedGet).toHaveBeenCalledTimes(2)
    })
  })

  it("editar-concluido (AGD2-03/D-06): Editar num concluído abre Editar item com o nome preenchido", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({
          nomeCliente: "Padaria Editável",
          concluido: true,
          atualizadoEm: hoje(),
        }),
      ],
    })

    renderList()

    await screen.findByText("Padaria Editável")
    fireEvent.click(screen.getByRole("button", { name: "Editar" }))

    expect(await screen.findByText("Editar item")).toBeInTheDocument()
    expect(screen.getByLabelText("Nome do cliente")).toHaveValue(
      "Padaria Editável"
    )
  })

  it("falha-acao: concluirAgenda2Item com erro mostra role=alert com a mensagem genérica", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ nomeCliente: "Padaria Falha" })],
    })
    mockedConcluir.mockResolvedValueOnce({
      error: { code: "salvar_falhou", message: "erro cru do banco" },
    })

    renderList()

    await screen.findByText("Padaria Falha")
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    const dialog = await screen.findByRole("dialog")
    fireEvent.click(within(dialog).getByRole("button", { name: "Concluir" }))

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente novamente."
    )
  })

  it("sem-busca-e-extras (D-11) + seletor de visão (AGD2-08): sem busca nem exportar; Lista ativa, Dia/Semana/Mês presentes e nenhuma leitura de período", async () => {
    mockedGet.mockResolvedValueOnce({ data: [buildItem()] })

    renderList()

    await screen.findByText("Hoje (1)")
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument()
    expect(screen.queryByText(/Exportar/)).not.toBeInTheDocument()

    expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    for (const nome of ["Dia", "Semana", "Mês"]) {
      expect(screen.getByRole("button", { name: nome })).toBeInTheDocument()
    }
    // Nenhuma grade de calendário: a navegação de período só existe fora da Lista.
    expect(
      screen.queryByRole("button", { name: "Período anterior" })
    ).not.toBeInTheDocument()
    expect(mockedPeriodo).not.toHaveBeenCalled()
  })

  it("supervisor-filtro (AGD2-07/D-17/D-18): rótulo Vendedor, Todos os vendedores, os dois itens com nome, e filtrar por Bruno Lima", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({
          nomeCliente: "Cliente da Ana",
          responsavel: "v-ana",
          responsavelNome: "Ana Souza",
        }),
        buildItem({
          nomeCliente: "Cliente do Bruno",
          responsavel: "v-bruno",
          responsavelNome: "Bruno Lima",
        }),
      ],
    })

    renderList({ isSupervisor: true })

    await screen.findByText("Vendedor")
    expect(screen.getByText("Todos os vendedores")).toBeInTheDocument()
    expect(screen.getByText("Cliente da Ana")).toBeInTheDocument()
    expect(screen.getByText("Cliente do Bruno")).toBeInTheDocument()
    expect(screen.getAllByText("Ana Souza").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Bruno Lima").length).toBeGreaterThan(0)

    await selecionarVendedor("Bruno Lima")

    expect(screen.getByText("Cliente do Bruno")).toBeInTheDocument()
    expect(screen.queryByText("Cliente da Ana")).not.toBeInTheDocument()
  })

  it("supervisor-somente-leitura (D-16): nenhum botão de escrita aparece para o Supervisor", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [
        buildItem({
          nomeCliente: "Cliente do Time",
          responsavel: "v-ana",
          responsavelNome: "Ana Souza",
        }),
      ],
    })

    renderList({ isSupervisor: true })

    await screen.findByText("Cliente do Time")
    expect(
      screen.queryByRole("button", { name: "Adicionar visita" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Editar" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Apagar" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Concluir" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Desmarcar" })
    ).not.toBeInTheDocument()
  })

  it("supervisor-vazio: leitura vazia para o Supervisor mostra a copy do time sem botão de adicionar", async () => {
    mockedGet.mockResolvedValueOnce({ data: [] })

    renderList({ isSupervisor: true })

    expect(
      await screen.findByText("Nenhum item na Agenda do time")
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Adicionar visita" })
    ).not.toBeInTheDocument()
  })
})

/**
 * Quick 261103-j1v — tarefas das fichas dos clientes na Lista: concluir e
 * desmarcar pela MESMA ação da ficha (`toggleTarefa`), Abrir ficha, aviso de
 * falha parcial e aviso de "visita parecida" enxergando as tarefas. Os casos
 * acima, de itens manuais, não foram editados.
 */
const mockedToggle = vi.mocked(toggleTarefa)
const mockedCriar = vi.mocked(criarAgenda2Item)

let nextTarefa = 0
function buildTarefa(partial: Partial<Agenda2Item> = {}): Agenda2Item {
  nextTarefa += 1
  const tarefaId = `t${nextTarefa}`
  return buildItem({
    id: `tarefa-${tarefaId}`,
    nomeCliente: "Padaria Sol",
    bairro: "",
    atualizadoEm: dataRelativa(0),
    tarefa: { tarefaId, clienteId: `c${nextTarefa}`, tipoNome: "Visitar" },
    ...partial,
  })
}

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

describe("Agenda2List — tarefas das fichas (quick 261103-j1v)", () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedConcluir.mockReset()
    mockedDesmarcar.mockReset()
    mockedApagar.mockReset()
    mockedPeriodo.mockReset()
    mockedToggle.mockReset()
    mockedCriar.mockReset()
    fichaState.props = null
    nextTarefa = 0
  })

  it("lista-mostra-tarefa: aparece em Hoje com o selo, o tipo e o nome do cliente", async () => {
    mockedGet.mockResolvedValueOnce({ data: [buildTarefa()] })

    const { container } = renderList()

    expect(await screen.findByText("Hoje (1)")).toBeInTheDocument()
    expect(screen.getByText("Padaria Sol")).toBeInTheDocument()
    expect(
      container.querySelector('[data-slot="agenda2-tag-tarefa"]')
    ).toHaveTextContent("Tarefa do cliente")
    expect(
      container.querySelector('[data-slot="agenda2-tipo-tarefa"]')
    ).toHaveTextContent("Visitar")
  })

  it("concluir-tarefa: chama toggleTarefa(id cru, true) uma vez, sem janela e sem a ação manual; recarrega", async () => {
    mockedGet.mockResolvedValue({ data: [buildTarefa()] })
    mockedToggle.mockResolvedValueOnce({ data: { id: "t1" } })

    renderList()
    await screen.findByText("Hoje (1)")

    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    await vi.waitFor(() => expect(mockedToggle).toHaveBeenCalledTimes(1))
    expect(mockedToggle).toHaveBeenCalledWith("t1", true)
    expect(mockedConcluir).not.toHaveBeenCalled()
    expect(screen.queryByText("Concluir visita")).not.toBeInTheDocument()
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))
  })

  it("concluir-tarefa-erro: result.error e exceção mostram o alerta fixo", async () => {
    mockedGet.mockResolvedValue({ data: [buildTarefa()] })
    mockedToggle.mockResolvedValueOnce({ error: { code: "generic" } })

    renderList()
    await screen.findByText("Hoje (1)")
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente novamente."
    )

    mockedToggle.mockRejectedValueOnce(new Error("rede"))
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))

    await vi.waitFor(() => expect(mockedToggle).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente novamente."
    )
  })

  it("desmarcar-tarefa: chama toggleTarefa(id cru, false) e não a ação manual", async () => {
    mockedGet.mockResolvedValue({ data: [buildTarefa({ concluido: true })] })
    mockedToggle.mockResolvedValueOnce({ data: { id: "t1" } })

    renderList()
    await screen.findByText("Hoje (1)")

    fireEvent.click(screen.getByRole("button", { name: "Desmarcar" }))

    await vi.waitFor(() => expect(mockedToggle).toHaveBeenCalledTimes(1))
    expect(mockedToggle).toHaveBeenCalledWith("t1", false)
    expect(mockedDesmarcar).not.toHaveBeenCalled()
  })

  it("item-manual-intacto: Concluir abre a janela e Desmarcar chama a ação manual", async () => {
    mockedGet.mockResolvedValue({
      data: [
        buildItem({ id: "manual-1", nomeCliente: "Mercado Manual" }),
        buildItem({ id: "manual-2", nomeCliente: "Feito Manual", concluido: true }),
      ],
    })
    mockedDesmarcar.mockResolvedValue({ data: true })

    renderList()
    await screen.findByText("Hoje (2)")

    fireEvent.click(screen.getByRole("button", { name: "Concluir" }))
    expect(await screen.findByText("Concluir visita")).toBeInTheDocument()
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" })
    )
    fireEvent.click(screen.getByRole("button", { name: "Desmarcar" }))

    await vi.waitFor(() => expect(mockedDesmarcar).toHaveBeenCalledWith("manual-2"))
    expect(mockedToggle).not.toHaveBeenCalled()
  })

  it("abrir-ficha: abre com o clienteId da tarefa; fechar, salvar, apagar e encerrar recarregam", async () => {
    mockedGet.mockResolvedValue({ data: [buildTarefa()] })

    renderList()
    await screen.findByText("Hoje (1)")
    expect(mockedGet).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole("button", { name: "Abrir ficha" }))
    expect(await screen.findByText("ficha-aberta:c1")).toBeInTheDocument()
    // O vendedor nunca recebe o botão de apagar CLIENTE (sem currentUserId).
    expect(fichaState.props?.currentUserId).toBeUndefined()
    expect(fichaState.props?.isSupervisor).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "ficha-salvar" }))
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole("button", { name: "ficha-apagar" }))
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(3))
    fireEvent.click(screen.getByRole("button", { name: "ficha-encerrar" }))
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(4))

    fireEvent.click(screen.getByRole("button", { name: "ficha-fechar" }))
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(5))
    expect(screen.queryByText("ficha-aberta:c1")).not.toBeInTheDocument()
  })

  it("supervisor: tarefa com o nome do vendedor e só 'Abrir ficha'; a ficha abre", async () => {
    mockedGet.mockResolvedValue({
      data: [buildTarefa({ responsavel: "v-ana", responsavelNome: "Ana Souza" })],
    })

    renderList({ isSupervisor: true })

    expect(await screen.findByText("Padaria Sol")).toBeInTheDocument()
    expect(screen.getByText("Ana Souza")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Concluir" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Editar" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Apagar" })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Abrir ficha" }))
    expect(await screen.findByText("ficha-aberta:c1")).toBeInTheDocument()
    expect(fichaState.props?.isSupervisor).toBe(true)
  })

  it("aviso-tarefas-falharam (P-08): visita manual + aviso + Tentar novamente; sem a marca o aviso some", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ nomeCliente: "Mercado Manual" })],
      tarefasFalharam: true,
    })

    const { container } = renderList()

    expect(await screen.findByText("Mercado Manual")).toBeInTheDocument()
    const aviso = container.querySelector('[data-slot="agenda2-aviso-tarefas"]')
    expect(aviso).toHaveTextContent("Tarefas do cliente não carregaram.")
    expect(
      screen.queryByText("Não foi possível carregar sua Agenda. Tente novamente.")
    ).not.toBeInTheDocument()

    mockedGet.mockResolvedValueOnce({
      data: [buildItem({ nomeCliente: "Mercado Manual" })],
    })
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }))

    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))
    await vi.waitFor(() =>
      expect(container.querySelector('[data-slot="agenda2-aviso-tarefas"]')).toBeNull()
    )
  })

  it("sem-aviso-quando-tudo-certo: o aviso nunca aparece sem a marca", async () => {
    mockedGet.mockResolvedValueOnce({ data: [buildItem()] })

    const { container } = renderList()
    await screen.findByText("Hoje (1)")

    expect(container.querySelector('[data-slot="agenda2-aviso-tarefas"]')).toBeNull()
  })

  it("visita-parecida-com-tarefa (P-10): digitar o nome exibido de uma tarefa de hoje avisa e não cria", async () => {
    mockedGet.mockResolvedValue({
      data: [buildTarefa({ nomeCliente: "Padaria Sol", data: dataRelativa(0) })],
    })

    renderList()
    await screen.findByText("Hoje (1)")

    fireEvent.click(screen.getByRole("button", { name: "Adicionar visita" }))
    const dialogo = await screen.findByRole("dialog")
    fireEvent.change(within(dialogo).getByLabelText("Nome do cliente"), {
      target: { value: "padaria sol" },
    })
    fireEvent.change(within(dialogo).getByLabelText("Bairro"), {
      target: { value: "Centro" },
    })
    selecionarDataNoCalendario("Selecionar data", new Date())
    fireEvent.click(within(dialogo).getByRole("button", { name: "Adicionar visita" }))

    expect(
      await within(dialogo).findByText(/Já existe um item parecido para/)
    ).toBeInTheDocument()
    expect(mockedCriar).not.toHaveBeenCalled()
  })
})

/**
 * Fase 34 (D-01) — tarefa aberta SEM data na Lista: etiqueta em "Hoje" e
 * "Definir data" pela MESMA ação da ficha (`atualizarDataTarefa`), com recarga.
 */
const mockedDefinirData = vi.mocked(atualizarDataTarefa)

describe("Agenda2List — tarefa sem data (Fase 34, D-01)", () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedConcluir.mockReset()
    mockedDesmarcar.mockReset()
    mockedApagar.mockReset()
    mockedPeriodo.mockReset()
    mockedToggle.mockReset()
    mockedCriar.mockReset()
    mockedDefinirData.mockReset()
    mockedAtualizar.mockReset()
    fichaState.props = null
    nextTarefa = 0
  })

  function buildSemData(partial: Partial<Agenda2Item> = {}): Agenda2Item {
    nextTarefa += 1
    const tarefaId = `s${nextTarefa}`
    return buildItem({
      id: `tarefa-${tarefaId}`,
      nomeCliente: "Padaria Sol",
      bairro: "",
      data: dataRelativa(0),
      atualizadoEm: dataRelativa(0),
      tarefa: {
        tarefaId,
        clienteId: `c${nextTarefa}`,
        tipoNome: "Visitar",
        semData: true,
      },
      ...partial,
    })
  }

  it("hoje-com-etiqueta: aparece em 'Hoje (1)' com 'Sem data — defina uma' e sem seção Atrasado", async () => {
    mockedGet.mockResolvedValueOnce({ data: [buildSemData()] })

    const { container } = renderList()

    expect(await screen.findByText("Hoje (1)")).toBeInTheDocument()
    expect(
      container.querySelector('[data-slot="agenda2-sem-data"]')
    ).toHaveTextContent("Sem data — defina uma")
    expect(screen.queryByText(/^Atrasado \(/)).not.toBeInTheDocument()
  })

  it("definir-data: 'Definir data' + hoje chama atualizarDataTarefa(id cru, AAAA-MM-DD) uma vez e relê a Agenda; nenhuma ação manual", async () => {
    mockedGet.mockResolvedValue({ data: [buildSemData()] })
    mockedDefinirData.mockResolvedValueOnce({ data: { id: "s1" } })

    renderList()
    await screen.findByText("Hoje (1)")

    selecionarDataNoCalendario("Definir data", new Date())

    await vi.waitFor(() => expect(mockedDefinirData).toHaveBeenCalledTimes(1))
    expect(mockedDefinirData).toHaveBeenCalledWith(
      "s1",
      format(new Date(), "yyyy-MM-dd")
    )
    await vi.waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2))
    expect(mockedAtualizar).not.toHaveBeenCalled()
    expect(mockedToggle).not.toHaveBeenCalled()
  })

  it("definir-data-erro: result.error e exceção mostram o alerta fixo", async () => {
    mockedGet.mockResolvedValue({ data: [buildSemData()] })
    mockedDefinirData.mockResolvedValueOnce({ error: { code: "generic" } })

    renderList()
    await screen.findByText("Hoje (1)")
    selecionarDataNoCalendario("Definir data", new Date())

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente novamente."
    )

    // O calendário continua aberto (como na ficha): escolher o dia de novo.
    mockedDefinirData.mockRejectedValueOnce(new Error("rede"))
    const botaoDoDia = document.querySelector(seletorDoDia(new Date()))
    expect(botaoDoDia).not.toBeNull()
    fireEvent.click(botaoDoDia as Element)

    await vi.waitFor(() => expect(mockedDefinirData).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível salvar. Tente novamente."
    )
  })

  it("supervisor: vê a etiqueta mas não o botão 'Definir data'", async () => {
    mockedGet.mockResolvedValueOnce({ data: [buildSemData()] })

    const { container } = renderList({ isSupervisor: true })

    expect(await screen.findByText("Hoje (1)")).toBeInTheDocument()
    expect(
      container.querySelector('[data-slot="agenda2-sem-data"]')
    ).not.toBeNull()
    expect(screen.queryByText("Definir data")).not.toBeInTheDocument()
  })
})
