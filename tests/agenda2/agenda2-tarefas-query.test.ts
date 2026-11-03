import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Quick 261103-j1v — testes das três leituras das tarefas da ficha para a
 * Agenda 2 (lib/supabase/queries/agenda2Tarefas.ts). Mock completo de
 * `@/lib/supabase/server` (nenhum teste lê o banco real), mesmo molde de
 * tests/agenda2/agenda2-query.test.ts: vi.hoisted + construtor encadeável
 * que registra cada filtro. A contagem termina num objeto "thenable", como
 * o supabase-js real. `now` fixo por construtor numérico/UTC (nunca texto).
 */
const { getUserSpy, fromSpy, selectSpy, chamadasSpy, rangeSpy, contagemSpy } =
  vi.hoisted(() => ({
    getUserSpy: vi.fn(),
    fromSpy: vi.fn(),
    selectSpy: vi.fn(),
    chamadasSpy: vi.fn(),
    rangeSpy: vi.fn(),
    contagemSpy: vi.fn(),
  }))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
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

          const builder: Record<string, unknown> = {}
          for (const metodo of ["not", "neq", "or", "gte", "lte", "eq", "order"]) {
            builder[metodo] = (...args: unknown[]) => {
              chamadasSpy(metodo, ...args)
              return builder
            }
          }
          builder.range = (inicio: number, fim: number) => rangeSpy(inicio, fim)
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
  }),
}))

import {
  getTarefasClienteAgenda2,
  getTarefasClienteAgenda2Periodo,
  getTarefasClientePendentesCount,
  SELECT_TAREFAS_AGENDA2,
} from "@/lib/supabase/queries/agenda2Tarefas"

// 2026-09-28 10:00 local; dia de São Paulo = 2026-09-28 (qualquer fuso razoável)
const now = new Date(Date.UTC(2026, 8, 28, 15, 0))

function chamadas(metodo: string): unknown[][] {
  return chamadasSpy.mock.calls
    .filter((c) => c[0] === metodo)
    .map((c) => c.slice(1))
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
  chamadasSpy.mockReset()
  rangeSpy.mockReset()
  contagemSpy.mockReset()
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
  it("leitura: from('tarefas') uma vez, select exato, sem rpc", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })

    await getTarefasClienteAgenda2(now)

    expect(fromSpy).toHaveBeenCalledTimes(1)
    expect(fromSpy).toHaveBeenCalledWith("tarefas")
    expect(selectSpy.mock.calls[0][0]).toBe(SELECT_TAREFAS_AGENDA2)
  })

  it("filtros: data não nula, cliente não encerrado, sem filtro de dono", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [], error: null })

    await getTarefasClienteAgenda2(now)

    expect(chamadas("not")).toEqual([["data_conclusao", "is", null]])
    expect(chamadas("neq")).toEqual([["clientes.status_acompanhamento", "encerrado"]])
    expect(chamadas("eq")).toEqual([])
  })

  it("corte folgado: or com abertas presas ao limite de 90 dias, ontem e now-48h", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [], error: null })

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

  it("ordem: data_conclusao, criado_em, id ascendentes", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [], error: null })

    await getTarefasClienteAgenda2(now)

    expect(chamadas("order")).toEqual([
      ["data_conclusao", { ascending: true }],
      ["criado_em", { ascending: true }],
      ["id", { ascending: true }],
    ])
  })

  it("mapeamento: nome fantasia, id prefixado, bairro vazio, tarefa preenchida", async () => {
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

  it("erro: rejeita", async () => {
    rangeSpy.mockResolvedValueOnce({ data: null, error: { message: "falha" } })
    await expect(getTarefasClienteAgenda2(now)).rejects.toThrow()
  })
})

describe("getTarefasClienteAgenda2Periodo (calendário)", () => {
  it("gte/lte em data_conclusao, sem or, mesmos filtros e ordem, paginada", async () => {
    rangeSpy.mockResolvedValueOnce({ data: [fakeRow()], error: null })

    const resultado = await getTarefasClienteAgenda2Periodo("2026-09-21", "2026-09-27")

    expect(fromSpy).toHaveBeenCalledWith("tarefas")
    expect(selectSpy.mock.calls[0][0]).toBe(SELECT_TAREFAS_AGENDA2)
    expect(chamadas("gte")).toEqual([["data_conclusao", "2026-09-21"]])
    expect(chamadas("lte")).toEqual([["data_conclusao", "2026-09-27"]])
    expect(chamadas("or")).toEqual([])
    expect(chamadas("eq")).toEqual([])
    expect(chamadas("not")).toEqual([["data_conclusao", "is", null]])
    expect(chamadas("neq")).toEqual([["clientes.status_acompanhamento", "encerrado"]])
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
    expect(await getTarefasClienteAgenda2Periodo("2026-09-01", "2026-10-11")).toHaveLength(
      1005
    )

    rangeSpy.mockResolvedValueOnce({ data: null, error: { message: "falha" } })
    await expect(
      getTarefasClienteAgenda2Periodo("2026-09-01", "2026-10-11")
    ).rejects.toThrow()
  })
})

describe("getTarefasClientePendentesCount (selo do menu)", () => {
  it("sem usuário: 0 sem chamar from", async () => {
    getUserSpy.mockResolvedValue({ data: { user: null } })

    expect(await getTarefasClientePendentesCount(now)).toBe(0)
    expect(fromSpy).not.toHaveBeenCalled()
  })

  it("com usuário: contagem head, filtro de dono explícito, aberta, até hoje, limite de 90 dias", async () => {
    getUserSpy.mockResolvedValue({ data: { user: { id: "u1" } } })
    contagemSpy.mockReturnValue({ count: 4, error: null })
    // 22:30 de 03/11 em Brasília
    const tarde = new Date("2026-11-04T01:30:00Z")

    const resultado = await getTarefasClientePendentesCount(tarde)

    expect(resultado).toBe(4)
    expect(fromSpy).toHaveBeenCalledWith("tarefas")
    expect(selectSpy).toHaveBeenCalledWith("id, clientes!inner(responsavel, status_acompanhamento)", {
      count: "exact",
      head: true,
    })
    expect(chamadas("eq")).toEqual([
      ["concluida", false],
      ["clientes.responsavel", "u1"],
    ])
    expect(chamadas("not")).toEqual([["data_conclusao", "is", null]])
    expect(chamadas("gte")).toEqual([["data_conclusao", "2026-08-05"]])
    expect(chamadas("lte")).toEqual([["data_conclusao", "2026-11-03"]])
    expect(chamadas("neq")).toEqual([["clientes.status_acompanhamento", "encerrado"]])
  })

  it("erro rejeita; count nulo vira 0", async () => {
    getUserSpy.mockResolvedValue({ data: { user: { id: "u1" } } })

    contagemSpy.mockReturnValueOnce({ count: null, error: { message: "falha" } })
    await expect(getTarefasClientePendentesCount(now)).rejects.toThrow()

    contagemSpy.mockReturnValueOnce({ count: null, error: null })
    expect(await getTarefasClientePendentesCount(now)).toBe(0)
  })
})
