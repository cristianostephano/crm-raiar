// @vitest-environment jsdom
/**
 * Fase 34 (plano 34-05, D-05/D-07/D-08) — integração do Kanban com a janela
 * "Quer marcar uma tarefa com data?" depois de um movimento de cartão.
 *
 * Aqui o caminho das SETAS (Avançar/Voltar) é exercitado de ponta a ponta no
 * jsdom. A janela só aparece depois de um movimento confirmado, vale para
 * vendedor e Supervisor (D-07) e nunca aparece ao entrar em "Aguardando primeiro Pedido"
 * (D-08). Nada é criado sem o clique em "Marcar tarefa".
 *
 * Dados de teste: só nomes/ids inventados (LGPD) — nenhum cliente, vendedor ou
 * contato real aparece neste arquivo.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { format } from "date-fns"
import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/actions/funil", () => ({
  moverCard: vi.fn(),
}))

vi.mock("@/app/actions/tarefas", () => ({
  adicionarTarefa: vi.fn(),
  getTiposTarefa: vi.fn(),
}))

vi.mock("@/components/clientes/ClienteDetailSheet", () => ({
  ClienteDetailSheet: () => null,
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(),
}))

import { moverCard } from "@/app/actions/funil"
import { adicionarTarefa, getTiposTarefa } from "@/app/actions/tarefas"
import { KanbanBoard } from "@/components/clientes/KanbanBoard"
import { ETAPA_KEYS, type EtapaKey } from "@/lib/funil/etapas"
import type {
  ClienteListItem,
  ClientesAgrupadosPorEtapa,
} from "@/lib/supabase/queries/clientes"

const mockedMover = vi.mocked(moverCard)
const mockedAdicionar = vi.mocked(adicionarTarefa)
const mockedTipos = vi.mocked(getTiposTarefa)

const CLIENTE_ID = "cliente-inventado-1"
const TITULO_JANELA = "Quer marcar uma tarefa com data?"

const TIPOS = [
  { id: "tipo-visitar-inventado", nome: "Visitar" },
  { id: "tipo-reuniao-inventado", nome: "Reunião" },
]

function buildClienteListItem(
  overrides: Partial<ClienteListItem> = {}
): ClienteListItem {
  return {
    id: CLIENTE_ID,
    razao_social: "Padaria Inventada",
    nome_fantasia: null,
    categoria_id: "cat-inventada-1",
    categoria_nome: "FS",
    responsavel: "vendedor-inventado-1",
    responsavel_nome: "Vendedora Inventada",
    etapa: "aguardando_data_reuniao",
    status_acompanhamento: "em_andamento",
    cidade: null,
    estado: null,
    contato: null,
    telefone: null,
    email: null,
    numero_de_lojas: null,
    produtos: [],
    posicao: 1,
    etapa_alterada_em: new Date().toISOString(),
    tarefas_abertas: [],
    isOverdue: false,
    overdue_tooltip: null,
    incompleto: false,
    ...overrides,
  }
}

function buildGrouped(
  etapa: EtapaKey,
  clientes: ClienteListItem[]
): ClientesAgrupadosPorEtapa {
  const grouped = {} as ClientesAgrupadosPorEtapa
  for (const key of ETAPA_KEYS) {
    grouped[key] = []
  }
  grouped[etapa] = clientes
  return grouped
}

function renderBoard({
  callerRole = "vendedor",
  etapa = "aguardando_data_reuniao",
}: {
  callerRole?: "vendedor" | "supervisor"
  etapa?: EtapaKey
} = {}) {
  const grouped = buildGrouped(etapa, [buildClienteListItem({ etapa })])
  return render(
    <KanbanBoard
      grouped={grouped}
      callerRole={callerRole}
      currentUserId="usuario-inventado-1"
      categoriaOptions={[]}
      produtoOptions={[]}
    />
  )
}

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

async function escolherTipo(nome: string) {
  fireEvent.click(screen.getByRole("combobox", { name: "Tipo de tarefa" }))
  const opcao = await screen.findByRole("option", { name: nome })
  fireEvent.pointerDown(opcao)
  fireEvent.click(opcao)
}

beforeEach(() => {
  vi.clearAllMocks()
  mockedMover.mockResolvedValue({ data: true })
  mockedTipos.mockResolvedValue({ data: TIPOS })
  mockedAdicionar.mockResolvedValue({ data: { id: "tarefa-inventada-1" } })
})

describe("Kanban — sugestão de tarefa depois das setas (D-05, D-07, D-08)", () => {
  it("abre-depois-de-avancar: movimento OK abre a janela com o nome do cliente e não cria nada", async () => {
    renderBoard()

    fireEvent.click(screen.getByLabelText("Avançar para a próxima etapa"))

    const titulo = await screen.findByText(TITULO_JANELA)
    expect(titulo).toBeInTheDocument()
    const dialogo = screen.getByRole("dialog")
    expect(within(dialogo).getByText(/Padaria Inventada/)).toBeInTheDocument()
    expect(mockedAdicionar).not.toHaveBeenCalled()
    expect(mockedMover).toHaveBeenCalledTimes(1)
    expect(mockedMover).toHaveBeenCalledWith(
      CLIENTE_ID,
      "aguardando_feedback",
      expect.any(Number)
    )
  })

  it("abre-depois-de-voltar: movimento OK pela seta de voltar também abre a janela", async () => {
    renderBoard()

    fireEvent.click(screen.getByLabelText("Voltar para a etapa anterior"))

    expect(await screen.findByText(TITULO_JANELA)).toBeInTheDocument()
    expect(mockedMover).toHaveBeenCalledTimes(1)
    expect(mockedMover).toHaveBeenCalledWith(
      CLIENTE_ID,
      "conversa_comprador",
      expect.any(Number)
    )
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it("falhou-nao-abre: movimento com erro não abre a janela e mostra o erro como hoje", async () => {
    mockedMover.mockResolvedValue({
      error: { code: "mover_falhou", message: "Falha inventada." },
    })
    renderBoard()

    fireEvent.click(screen.getByLabelText("Avançar para a próxima etapa"))

    expect(await screen.findByText("Falha inventada.")).toBeInTheDocument()
    expect(screen.queryByText(TITULO_JANELA)).not.toBeInTheDocument()
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it("supervisor-abre (D-07): o Supervisor também recebe a sugestão", async () => {
    renderBoard({ callerRole: "supervisor" })

    fireEvent.click(screen.getByLabelText("Avançar para a próxima etapa"))

    expect(await screen.findByText(TITULO_JANELA)).toBeInTheDocument()
    const dialogo = screen.getByRole("dialog")
    expect(within(dialogo).getByText(/Padaria Inventada/)).toBeInTheDocument()
    expect(mockedAdicionar).not.toHaveBeenCalled()
  })

  it.each(["vendedor", "supervisor"] as const)(
    "final-nao-abre (D-08): entrar em 'Aguardando primeiro Pedido' não abre a janela (%s)",
    async (callerRole) => {
      renderBoard({ callerRole, etapa: "em_cadastro_produto" })

      fireEvent.click(screen.getByLabelText("Avançar para a próxima etapa"))

      await waitFor(() => expect(mockedMover).toHaveBeenCalledTimes(1))
      expect(mockedMover).toHaveBeenCalledWith(
        CLIENTE_ID,
        "primeira_venda",
        expect.any(Number)
      )
      // Espera o toast de sucesso (o movimento terminou) antes de afirmar a ausência.
      expect(await screen.findByText(/Card movido para/)).toBeInTheDocument()
      expect(screen.queryByText(TITULO_JANELA)).not.toBeInTheDocument()
    }
  )

  it("agora-nao: fecha a janela, não cria tarefa, não repete o movimento e o cartão continua na tela", async () => {
    renderBoard()

    fireEvent.click(screen.getByLabelText("Avançar para a próxima etapa"))
    await screen.findByText(TITULO_JANELA)

    fireEvent.click(screen.getByRole("button", { name: "Agora não" }))

    await waitFor(() =>
      expect(screen.queryByText(TITULO_JANELA)).not.toBeInTheDocument()
    )
    expect(mockedAdicionar).not.toHaveBeenCalled()
    expect(mockedMover).toHaveBeenCalledTimes(1)
    expect(screen.getByTitle("Padaria Inventada")).toBeInTheDocument()
  })

  it("marcar: com tipo e data cria a tarefa uma vez, mostra o toast e não repete o movimento", async () => {
    renderBoard()
    const hoje = new Date()

    fireEvent.click(screen.getByLabelText("Avançar para a próxima etapa"))
    await screen.findByText(TITULO_JANELA)
    await waitFor(() =>
      expect(
        screen.getByRole("combobox", { name: "Tipo de tarefa" })
      ).toBeInTheDocument()
    )

    await escolherTipo("Reunião")
    selecionarDataNoCalendario("Selecionar data", hoje)

    const marcar = screen.getByRole("button", { name: "Marcar tarefa" })
    await waitFor(() => expect(marcar).not.toBeDisabled())
    fireEvent.click(marcar)

    await waitFor(() => expect(mockedAdicionar).toHaveBeenCalledTimes(1))
    expect(mockedAdicionar).toHaveBeenCalledWith(
      CLIENTE_ID,
      "tipo-reuniao-inventado",
      format(hoje, "yyyy-MM-dd")
    )
    expect(
      await screen.findByText("Tarefa marcada. Ela aparece na Agenda.")
    ).toBeInTheDocument()
    expect(mockedMover).toHaveBeenCalledTimes(1)
  })
})

/**
 * Guarda estática dos DOIS pontos de movimento. O arrastar do dnd-kit não é
 * simulável de forma determinística no jsdom (o próprio
 * kanban-card-filtrado.test.tsx evita). Por isso o caminho de arrastar é
 * provado pela regra pura (tests/clientes/sugestao-tarefa-regra.test.ts, que
 * cobre origem === destino e etapa final) MAIS esta guarda de texto, e o
 * caminho das setas pela integração real acima.
 */
describe("guarda estática dos pontos de movimento (Fase 34, D-05)", () => {
  const fonte = readFileSync(
    path.join(process.cwd(), "components/clientes/KanbanBoard.tsx"),
    "utf8"
  )

  function trecho(inicio: string, fim: string): string {
    const i = fonte.indexOf(inicio)
    expect(i).toBeGreaterThanOrEqual(0)
    const f = fonte.indexOf(fim, i + inicio.length)
    expect(f).toBeGreaterThan(i)
    return fonte.slice(i, f)
  }

  it("guarda-dois-pontos: 2 chamadas de moverCard e 3 ocorrências de abrirSugestaoSeCabivel (definição + 2 chamadas)", () => {
    expect(fonte.match(/await moverCard\(/g) ?? []).toHaveLength(2)
    expect(fonte.match(/abrirSugestaoSeCabivel\(/g) ?? []).toHaveLength(3)
  })

  it("guarda-drag: no arrastar a chamada vem depois do erro e do toast de sucesso e recebe sourceEtapa, targetEtapa", () => {
    const drag = trecho(
      "async function handleDragEnd",
      "async function handleMoverEtapaAdjacente"
    )
    const chamada = drag.indexOf("abrirSugestaoSeCabivel(")
    expect(chamada).toBeGreaterThan(-1)
    expect(chamada).toBeGreaterThan(drag.indexOf("if (result.error)"))
    expect(chamada).toBeGreaterThan(drag.indexOf('showToast("success"'))
    expect(drag).toMatch(
      /abrirSugestaoSeCabivel\(\s*moving,\s*sourceEtapa,\s*targetEtapa/
    )
  })

  it("guarda-setas: nas setas a chamada vem depois do erro e recebe origem, destino", () => {
    const setas = trecho(
      "async function handleMoverEtapaAdjacente",
      "function handleOpenCliente"
    )
    const chamada = setas.indexOf("abrirSugestaoSeCabivel(")
    expect(chamada).toBeGreaterThan(-1)
    expect(chamada).toBeGreaterThan(setas.indexOf("if (result.error)"))
    expect(setas).toMatch(
      /abrirSugestaoSeCabivel\(\s*moving,\s*origem,\s*destino/
    )
  })

  it("guarda-sem-desfazer: abrirSugestaoSeCabivel nunca chama setGrouped nem moverCard", () => {
    const marcador = "function abrirSugestaoSeCabivel"
    const inicio = fonte.indexOf(marcador)
    expect(inicio).toBeGreaterThanOrEqual(0)
    const proxima = fonte.indexOf("function ", inicio + marcador.length)
    expect(proxima).toBeGreaterThan(inicio)
    const corpo = fonte.slice(inicio, proxima)
    expect(corpo).not.toContain("setGrouped")
    expect(corpo).not.toContain("moverCard")
  })
})
