import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Quick 261103-j1v + Fase 34 — testes das leituras das tarefas da ficha para
 * a Agenda 2 (lib/supabase/queries/agenda2Tarefas.ts). Mock completo de
 * `@/lib/supabase/server` (nenhum teste lê o banco real), mesmo molde de
 * tests/agenda2/agenda2-query.test.ts: vi.hoisted + construtor encadeável
 * que registra cada filtro POR CONSULTA (cada `select` abre uma consulta
 * nova). A leitura sem data é a única que usa `.is(...)`: o `range` dela vai
 * para `rangeSemDataSpy`, o das demais para `rangeSpy`. A contagem termina
 * num objeto "thenable", como o supabase-js real. `now` fixo por
 * construtor numérico/UTC (nunca texto). Todos os dados são inventados.
 */
type Consulta = {
  tabela: string
  colunas: string
  opcoes?: { count?: string; head?: boolean }
  registro: unknown[][]
}

const {
  getUserSpy,
  fromSpy,
  selectSpy,
  rangeSpy,
  rangeSemDataSpy,
  contagemSpy,
  createClientSpy,
  consultas,
} = vi.hoisted(() => ({
  getUserSpy: vi.fn(),
  fromSpy: vi.fn(),
  selectSpy: vi.fn(),
  rangeSpy: vi.fn(),
  rangeSemDataSpy: vi.fn(),
  contagemSpy: vi.fn(),
  createClientSpy: vi.fn(),
  consultas: [] as Consulta[],
}))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    createClientSpy()
    return {
      auth: { getUser: getUserSpy },
      rpc: () => {
        throw new Error("rpc não deve ser chamada")
      },
      from: (tabela: string) => {
        fromSpy(tabela)
        return {
          select: (colunas: string, opcoes?: { count?: string; head?: boolean }) => {
            selectSpy(colunas, opcoes)
            const ehContagem = Boolean(opcoes?.count)
            const consulta: Consulta = { tabela, colunas, opcoes, registro: [] }
            consultas.push(consulta)

            const builder: Record<string, unknown> = {}
            for (const metodo of ["is", "not", "neq", "or", "gte", "lte", "eq", "order"]) {
              builder[metodo] = (...args: unknown[]) => {
                consulta.registro.push([metodo, ...args])
                return builder
              }
            }
            builder.range = (inicio: number, fim: number) =>
              consulta.registro.some((r) => r[0] === "is")
                ? rangeSemDataSpy(inicio, fim)
                : rangeSpy(inicio, fim)
            if (ehContagem) {
              builder.then = (
                resolver: (valor: unknown) => unknown,
                rejeitar?: (erro: unknown) => unknown
              ) => Promise.resolve(contagemSpy()).then(resolver, rejeitar)
            }
            return builder
          },
        }
      },
    }
  },
}))

import {
  getTarefasClienteAgenda2,
  getTarefasClienteAgenda2Periodo,
  getTarefasClientePendentesCount,
  SELECT_TAREFAS_AGENDA2,
} from "@/lib/supabase/queries/agenda2Tarefas"

// 2026-09-28 10:00 local; dia de São Paulo = 2026-09-28 (qualquer fuso razoável)
const now = new Date(Date.UTC(2026, 8, 28, 15, 0))

/** Filtro de status fora da Agenda (D-06): encerrado + perdido. */
const STATUS_FORA = ["clientes.status_acompanhamento", "in", "(encerrado,perdido)"]

function usaIs(consulta: Consulta): boolean {
  return consulta.registro.some((r) => r[0] === "is")
}

function chamadasDe(lista: Consulta[], metodo: string): unknown[][] {
  return lista.flatMap((c) => c.registro.filter((r) => r[0] === metodo).map((r) => r.slice(1)))
}

/** Chamadas das consultas que NÃO usaram `is` (com data e contagem). */
function chamadas(metodo: string): unknown[][] {
  return chamadasDe(
    consultas.filter((c) => !usaIs(c)),
    metodo
  )
}

/** Chamadas só da consulta sem data (a única que usa `is`). */
function chamadasSemData(metodo: string): unknown[][] {
  return chamadasDe(consultas.filter(usaIs), metodo)
}

function fakeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "t-1",
    cliente_id: "c-1",
    data_conclusao: "2026-09-29",
    concluida: false,
    concluida_em: null,
    tipos_tarefa: { nome: "Visitar" },
    clientes: {
      razao_social: "Sol Alimentos LTDA",
      nome_fantasia: "Padaria Sol",
      responsavel: "v1",
      status_acompanhamento: "em_andamento",
      profiles: { nome: "Ana", sobrenome: "Souza" },
    },
    ...overrides,
  }
}

beforeEach(() => {
  getUserSpy.mockReset()
  fromSpy.mockReset()
  selectSpy.mockReset()
  rangeSpy.mockReset()
  rangeSemDataSpy.mockReset()
  contagemSpy.mockReset()
  createClientSpy.mockReset()
  consultas.length = 0
  rangeSpy.mockResolvedValue({ data: [], error: null })
  rangeSemDataSpy.mockResolvedValue({ data: [], error: null })
})

describe("SELECT_TAREFAS_AGENDA2", () => {
  it("texto exato do contrato e sem colunas pessoais a mais (LGPD)", () => {
    expect(SELECT_TAREFAS_AGENDA2).toBe(
      "id, cliente_id, data_conclusao, concluida, concluida_em, tipos_tarefa(nome), clientes!inner(razao_social, nome_fantasia, responsavel, status_acompanhamento, profiles(nome, sobrenome))"
    )
    for (const proibida of ["cnpj", "telefone", "email", "contato", "criado_em"]) {
      expect(SELECT_TAREFAS_AGENDA2).not.toContain(proibida)
    }
  })
})

describe("getTarefasClienteAgenda2 (Lista)", () => {
  it("lista-duas-leituras: from('tarefas') duas vezes, select exato nas duas, sem rpc", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })

    await getTarefasClienteAgenda2(now)

    expect(fromSpy).toHaveBeenCalledTimes(2)
    expect(fromSpy.mock.calls.map((c) => c[0])).toEqual(["tarefas", "tarefas"])
    expect(selectSpy).toHaveBeenCalledTimes(2)
    for (const chamada of selectSpy.mock.calls) {
      expect(chamada[0]).toBe(SELECT_TAREFAS_AGENDA2)
    }
  })

  it("lista-com-data: data não nula, cliente não encerrado nem perdido, sem filtro de dono", async () => {
    await getTarefasClienteAgenda2(now)

    expect(chamadas("not")).toEqual([["data_conclusao", "is", null], STATUS_FORA])
    expect(chamadas("neq")).toEqual([])
    expect(chamadas("eq")).toEqual([])
  })

  it("lista-sem-data-filtros: is null, aberta, não encerrado nem perdido, sem dono, ordem criado_em e id", async () => {
    await getTarefasClienteAgenda2(now)

    expect(chamadasSemData("is")).toEqual([["data_conclusao", null]])
    expect(chamadasSemData("eq")).toEqual([["concluida", false]])
    expect(chamadasSemData("not")).toEqual([STATUS_FORA])
    expect(chamadasSemData("neq")).toEqual([])
    expect(chamadasSemData("or")).toEqual([])
    expect(chamadasSemData("gte")).toEqual([])
    expect(chamadasSemData("lte")).toEqual([])
    expect(chamadasSemData("order")).toEqual([
      ["criado_em", { ascending: true }],
      ["id", { ascending: true }],
    ])
    // sem filtro de dono: a RLS escopa
    const eqDono = chamadasSemData("eq").filter((c) => c[0] === "clientes.responsavel")
    expect(eqDono).toEqual([])
  })

  it("corte folgado: or com abertas presas ao limite de 90 dias, ontem e now-48h (D-02)", async () => {
    await getTarefasClienteAgenda2(now)

    const ors = chamadas("or")
    expect(ors).toHaveLength(1)
    const filtro = ors[0][0] as string
    const limiteInstante = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString()
    expect(filtro).toContain("and(concluida.eq.false,data_conclusao.gte.2026-06-30)")
    expect(filtro).toContain("data_conclusao.gte.2026-09-27")
    expect(filtro).toContain(`concluida_em.gte.${limiteInstante}`)
    // nenhum "concluida.eq.false" solto fora do and(...)
    const semAnd = filtro.replace(/and\([^)]*\)/g, "")
    expect(semAnd).not.toContain("concluida.eq.false")
  })

  it("ordem: data_conclusao, criado_em, id ascendentes (leitura com data)", async () => {
    await getTarefasClienteAgenda2(now)

    expect(chamadas("order")).toEqual([
      ["data_conclusao", { ascending: true }],
      ["criado_em", { ascending: true }],
      ["id", { ascending: true }],
    ])
  })

  it("mapeamento: nome fantasia, id prefixado, bairro vazio, tarefa preenchida (sem a chave semData)", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })

    const resultado = await getTarefasClienteAgenda2(now)

    expect(resultado).toEqual([
      {
        id: "tarefa-t-1",
        nomeCliente: "Padaria Sol",
        bairro: "",
        data: "2026-09-29",
        concluido: false,
        atualizadoEm: "2026-09-29",
        oQueFazer: null,
        oQueFoiFeito: null,
        responsavel: "v1",
        responsavelNome: "Ana Souza",
        tarefa: { tarefaId: "t-1", clienteId: "c-1", tipoNome: "Visitar" },
      },
    ])
    expect("semData" in (resultado[0].tarefa ?? {})).toBe(false)
  })

  it("mapeamento: razão social sem fantasia, 'Sem nome', concluida_em, tipo e perfil nulos", async () => {
    rangeSpy.mockResolvedValueOnce({
      data: [
        fakeRow({
          id: "t-2",
          concluida: true,
          concluida_em: "2026-09-28T13:00:00+00:00",
          tipos_tarefa: null,
          clientes: {
            razao_social: "Sol Alimentos LTDA",
            nome_fantasia: null,
            responsavel: "v2",
            status_acompanhamento: "em_andamento",
            profiles: null,
          },
        }),
        fakeRow({
          id: "t-3",
          clientes: {
            razao_social: null,
            nome_fantasia: "  ",
            responsavel: "v2",
            status_acompanhamento: "em_andamento",
            profiles: null,
          },
        }),
      ],
      error: null,
    })

    const [a, b] = await getTarefasClienteAgenda2(now)

    expect(a.nomeCliente).toBe("Sol Alimentos LTDA")
    expect(a.concluido).toBe(true)
    expect(a.atualizadoEm).toBe("2026-09-28T13:00:00+00:00")
    expect(a.responsavelNome).toBeNull()
    expect(a.tarefa?.tipoNome).toBe("Tarefa")
    expect(b.nomeCliente).toBe("Sem nome")
  })

  it("mapeamento-sem-data: data_conclusao nula vira hoje de São Paulo com semData", async () => {
    rangeSemDataSpy.mockResolvedValueOnce({
      data: [fakeRow({ id: "t-9", data_conclusao: null })],
      error: null,
    })

    const resultado = await getTarefasClienteAgenda2(now)

    expect(resultado).toEqual([
      {
        id: "tarefa-t-9",
        nomeCliente: "Padaria Sol",
        bairro: "",
        data: "2026-09-28",
        concluido: false,
        atualizadoEm: "2026-09-28",
        oQueFazer: null,
        oQueFoiFeito: null,
        responsavel: "v1",
        responsavelNome: "Ana Souza",
        tarefa: { tarefaId: "t-9", clienteId: "c-1", tipoNome: "Visitar", semData: true },
      },
    ])
  })

  it("hoje de São Paulo: 22:30 de 03/11 em Brasília ainda é 03/11 para o item sem data", async () => {
    rangeSemDataSpy.mockResolvedValueOnce({
      data: [fakeRow({ id: "t-9", data_conclusao: null })],
      error: null,
    })

    const tarde = new Date("2026-11-04T01:30:00Z")
    const [item] = await getTarefasClienteAgenda2(tarde)

    expect(item.data).toBe("2026-11-03")
  })

  it("ordem-da-mescla: com data 27, 28, 29 + uma sem data -> 27, 28, sem data, 29", async () => {
    rangeSpy.mockResolvedValueOnce({
      data: [
        fakeRow({ id: "t-27", data_conclusao: "2026-09-27" }),
        fakeRow({ id: "t-28", data_conclusao: "2026-09-28" }),
        fakeRow({ id: "t-29", data_conclusao: "2026-09-29" }),
      ],
      error: null,
    })
    rangeSemDataSpy.mockResolvedValueOnce({
      data: [fakeRow({ id: "t-s", data_conclusao: null })],
      error: null,
    })

    const resultado = await getTarefasClienteAgenda2(now)

    expect(resultado.map((i) => i.id)).toEqual([
      "tarefa-t-27",
      "tarefa-t-28",
      "tarefa-t-s",
      "tarefa-t-29",
    ])
  })

  it("paginada: 1000 + 5 linhas viram 1005; segundo recorte (1000, 1999)", async () => {
    const p1 = Array.from({ length: 1000 }, (_, i) => fakeRow({ id: `t-${i}` }))
    const p2 = Array.from({ length: 5 }, (_, i) => fakeRow({ id: `t-${1000 + i}` }))
    rangeSpy
      .mockResolvedValueOnce({ data: p1, error: null })
      .mockResolvedValueOnce({ data: p2, error: null })

    const resultado = await getTarefasClienteAgenda2(now)

    expect(resultado).toHaveLength(1005)
    expect(rangeSpy.mock.calls[1]).toEqual([1000, 1999])
  })

  it("sem-data-paginada: 1000 + 5 linhas sem data viram 1005; segundo recorte (1000, 1999)", async () => {
    const mk = (i: number) => fakeRow({ id: `s-${i}`, data_conclusao: null })
    const p1 = Array.from({ length: 1000 }, (_, i) => mk(i))
    const p2 = Array.from({ length: 5 }, (_, i) => mk(1000 + i))
    rangeSemDataSpy
      .mockResolvedValueOnce({ data: p1, error: null })
      .mockResolvedValueOnce({ data: p2, error: null })

    const resultado = await getTarefasClienteAgenda2(now)

    expect(resultado).toHaveLength(1005)
    expect(rangeSemDataSpy.mock.calls[1]).toEqual([1000, 1999])
  })

  it("erro: rejeita", async () => {
    rangeSpy.mockResolvedValueOnce({ data: null, error: { message: "falha" } })
    await expect(getTarefasClienteAgenda2(now)).rejects.toThrow()
  })

  it("sem-data-erro: falha na leitura sem data rejeita (com a leitura com data OK)", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })
    rangeSemDataSpy.mockResolvedValueOnce({ data: null, error: { message: "falha" } })

    await expect(getTarefasClienteAgenda2(now)).rejects.toThrow()
  })
})

describe("getTarefasClienteAgenda2Periodo (calendário)", () => {
  it("gte/lte em data_conclusao, sem or, mesmos filtros e ordem, paginada (período sem hoje)", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })

    const resultado = await getTarefasClienteAgenda2Periodo("2026-09-21", "2026-09-27", now)

    expect(fromSpy).toHaveBeenCalledWith("tarefas")
    expect(selectSpy.mock.calls[0][0]).toBe(SELECT_TAREFAS_AGENDA2)
    expect(chamadas("gte")).toEqual([["data_conclusao", "2026-09-21"]])
    expect(chamadas("lte")).toEqual([["data_conclusao", "2026-09-27"]])
    expect(chamadas("or")).toEqual([])
    expect(chamadas("eq")).toEqual([])
    expect(chamadas("not")).toEqual([["data_conclusao", "is", null], STATUS_FORA])
    expect(chamadas("neq")).toEqual([])
    expect(chamadas("order")).toEqual([
      ["data_conclusao", { ascending: true }],
      ["criado_em", { ascending: true }],
      ["id", { ascending: true }],
    ])
    expect(resultado).toHaveLength(1)
    expect(resultado[0].id).toBe("tarefa-t-1")
  })

  it("paginada: 1000 + 5 linhas; erro rejeita", async () => {
    const p1 = Array.from({ length: 1000 }, (_, i) => fakeRow({ id: `t-${i}` }))
    const p2 = Array.from({ length: 5 }, (_, i) => fakeRow({ id: `t-${1000 + i}` }))
    rangeSpy
      .mockResolvedValueOnce({ data: p1, error: null })
      .mockResolvedValueOnce({ data: p2, error: null })
    expect(
      await getTarefasClienteAgenda2Periodo("2026-09-01", "2026-10-11", now)
    ).toHaveLength(1005)

    rangeSpy.mockResolvedValueOnce({ data: null, error: { message: "falha" } })
    await expect(
      getTarefasClienteAgenda2Periodo("2026-09-01", "2026-10-11", now)
    ).rejects.toThrow()
  })

  it("periodo-com-hoje: faz as duas leituras e devolve o item sem data em hoje com semData", async () => {
    rangeSpy.mockResolvedValueOnce({
      data: [fakeRow({ id: "t-29", data_conclusao: "2026-09-29" })],
      error: null,
    })
    rangeSemDataSpy.mockResolvedValueOnce({
      data: [fakeRow({ id: "t-9", data_conclusao: null })],
      error: null,
    })

    const resultado = await getTarefasClienteAgenda2Periodo("2026-09-21", "2026-09-30", now)

    expect(fromSpy).toHaveBeenCalledTimes(2)
    expect(resultado.map((i) => i.id)).toEqual(["tarefa-t-9", "tarefa-t-29"])
    expect(resultado[0].data).toBe("2026-09-28")
    expect(resultado[0].tarefa?.semData).toBe(true)
    // filtros da leitura com data: os de hoje, só com a exclusão de status trocada (D-06)
    expect(chamadas("not")).toEqual([["data_conclusao", "is", null], STATUS_FORA])
    expect(chamadas("gte")).toEqual([["data_conclusao", "2026-09-21"]])
    expect(chamadas("lte")).toEqual([["data_conclusao", "2026-09-30"]])
    expect(chamadas("neq")).toEqual([])
    expect(chamadasSemData("not")).toEqual([STATUS_FORA])
  })

  it("periodo-sem-hoje: uma leitura só e nenhuma consulta usa is", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })

    await getTarefasClienteAgenda2Periodo("2026-10-05", "2026-10-11", now)

    expect(fromSpy).toHaveBeenCalledTimes(1)
    expect(consultas.some(usaIs)).toBe(false)
    expect(rangeSemDataSpy).not.toHaveBeenCalled()
  })

  it("periodo com hoje na ponta (inclusive nas duas pontas): lê sem data", async () => {
    await getTarefasClienteAgenda2Periodo("2026-09-28", "2026-09-28", now)
    expect(consultas.some(usaIs)).toBe(true)
  })

  it("periodo-sem-data-erro: falha na leitura sem data rejeita", async () => {
    rangeSemDataSpy.mockResolvedValueOnce({ data: null, error: { message: "falha" } })

    await expect(
      getTarefasClienteAgenda2Periodo("2026-09-21", "2026-09-30", now)
    ).rejects.toThrow()
  })
})

describe("getTarefasClientePendentesCount (selo do menu)", () => {
  it("sem usuário: 0 sem chamar from", async () => {
    getUserSpy.mockResolvedValue({ data: { user: null } })

    expect(await getTarefasClientePendentesCount(now)).toBe(0)
    expect(fromSpy).not.toHaveBeenCalled()
  })

  it("selo: contagem head, or único (sem data OU 90 dias até hoje), dono explícito, aberta, sem encerrado/perdido", async () => {
    getUserSpy.mockResolvedValue({ data: { user: { id: "u1" } } })
    contagemSpy.mockReturnValue({ count: 4, error: null })
    // 22:30 de 03/11 em Brasília
    const tarde = new Date("2026-11-04T01:30:00Z")

    const resultado = await getTarefasClientePendentesCount(tarde)

    expect(resultado).toBe(4)
    expect(fromSpy).toHaveBeenCalledTimes(1)
    expect(fromSpy).toHaveBeenCalledWith("tarefas")
    expect(selectSpy).toHaveBeenCalledWith("id, clientes!inner(responsavel, status_acompanhamento)", {
      count: "exact",
      head: true,
    })
    expect(chamadas("or")).toEqual([
      ["data_conclusao.is.null,and(data_conclusao.gte.2026-08-05,data_conclusao.lte.2026-11-03)"],
    ])
    expect(chamadas("eq")).toEqual([
      ["concluida", false],
      ["clientes.responsavel", "u1"],
    ])
    expect(chamadas("not")).toEqual([STATUS_FORA])
    expect(chamadas("gte")).toEqual([])
    expect(chamadas("lte")).toEqual([])
    expect(chamadas("neq")).toEqual([])
  })

  it("selo-so-estreita: dono e status ficam fora do or; dono vem da sessão; só o cliente da sessão, sem rpc", async () => {
    getUserSpy.mockResolvedValue({ data: { user: { id: "u-outro" } } })
    contagemSpy.mockReturnValue({ count: 1, error: null })

    await getTarefasClientePendentesCount(now)

    const filtroOr = chamadas("or")[0][0] as string
    expect(filtroOr).not.toContain("responsavel")
    expect(filtroOr).not.toContain("status_acompanhamento")
    const eqDono = chamadas("eq").filter((c) => c[0] === "clientes.responsavel")
    expect(eqDono).toEqual([["clientes.responsavel", "u-outro"]])
    // um único cliente criado: o da sessão do usuário (o dublê lança se houver rpc)
    expect(createClientSpy).toHaveBeenCalledTimes(1)
  })

  it("erro rejeita; count nulo vira 0", async () => {
    getUserSpy.mockResolvedValue({ data: { user: { id: "u1" } } })

    contagemSpy.mockReturnValueOnce({ count: null, error: { message: "falha" } })
    await expect(getTarefasClientePendentesCount(now)).rejects.toThrow()

    contagemSpy.mockReturnValueOnce({ count: null, error: null })
    expect(await getTarefasClientePendentesCount(now)).toBe(0)
  })
})

describe("paridade do filtro de status (D-06)", () => {
  it("as quatro consultas registram o mesmo not de status e nenhuma usa neq", async () => {
    getUserSpy.mockResolvedValue({ data: { user: { id: "u1" } } })
    contagemSpy.mockReturnValue({ count: 0, error: null })

    // Lista: com data + sem data
    await getTarefasClienteAgenda2(now)
    // Calendário com hoje no período: com data + sem data
    await getTarefasClienteAgenda2Periodo("2026-09-21", "2026-09-30", now)
    // Selo
    await getTarefasClientePendentesCount(now)

    expect(consultas).toHaveLength(5)
    for (const consulta of consultas) {
      const filtrosDeStatus = consulta.registro.filter(
        (r) => r[0] === "not" && r[1] === "clientes.status_acompanhamento"
      )
      expect(filtrosDeStatus).toEqual([["not", ...STATUS_FORA]])
      expect(consulta.registro.some((r) => r[0] === "neq")).toBe(false)
    }
  })
})
