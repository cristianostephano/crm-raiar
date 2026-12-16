import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Dublê do banco para as ações (molde de tarefas-revalida-agenda.test.ts),
 * com `createClient` espionado para afirmar "nem foi chamado" nas recusas.
 * Nenhum acesso ao banco real.
 */
const {
  createClientSpy,
  fromSpy,
  updateSpy,
  insertSpy,
  eqSpy,
  maybeSingleSpy,
  singleSpy,
  revalidateSpy,
} = vi.hoisted(() => ({
  createClientSpy: vi.fn(),
  fromSpy: vi.fn(),
  updateSpy: vi.fn(),
  insertSpy: vi.fn(),
  eqSpy: vi.fn(),
  maybeSingleSpy: vi.fn(),
  singleSpy: vi.fn(),
  revalidateSpy: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: revalidateSpy }))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    createClientSpy()
    return {
      from: (tabela: string) => {
        fromSpy(tabela)
        return {
          update: (valores: Record<string, unknown>) => {
            updateSpy(valores)
            return {
              eq: (campo: string, valor: unknown) => {
                eqSpy(campo, valor)
                return { select: () => ({ maybeSingle: maybeSingleSpy }) }
              },
            }
          },
          insert: (valores: Record<string, unknown>) => {
            insertSpy(valores)
            return { select: () => ({ single: singleSpy }) }
          },
        }
      },
    }
  },
}))

import { adicionarTarefa, atualizarDataTarefa } from "@/app/actions/tarefas"
import {
  adicionarTarefaSchema,
  atualizarDataTarefaSchema,
  dataConclusaoTarefaSchema,
  ehDataIsoValida,
  tarefaUuidSchema,
} from "../../lib/validations/tarefa"

/**
 * Fase 34 (plano 34-02) — testes dos schemas das duas Server Actions de
 * tarefa que a fase passa a chamar de lugares novos: `atualizarDataTarefa`
 * ("Definir data" da Agenda, D-01) e `adicionarTarefa` (sugestão ao mover o
 * cartão, D-05). Só FORMATO: quem pode mexer em qual tarefa continua sendo
 * decidido pela RLS. Todos os valores abaixo são inventados.
 */
const UUID_CLIENTE = "3f1c2a4e-8b7d-4c1a-9e2f-6a5b4c3d2e1f"
const UUID_TIPO = "7a9d1b2c-5e4f-4a3b-8c2d-1e0f9a8b7c6d"
const UUID_TAREFA = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"
const VALOR_DISTINTIVO = "valor-inventado-xyz"

describe("schemas das ações de tarefa (Fase 34)", () => {
  describe("tarefaUuidSchema", () => {
    it("aceita um uuid v4", () => {
      expect(tarefaUuidSchema.safeParse(UUID_CLIENTE).success).toBe(true)
    })

    it.each(["t1", "", "abc", "3f1c2a4e8b7d4c1a9e2f6a5b4c3d2e1f"])(
      "recusa %j",
      (valor) => {
        expect(tarefaUuidSchema.safeParse(valor).success).toBe(false)
      }
    )
  })

  describe("ehDataIsoValida", () => {
    it("aceita data de calendário válida", () => {
      expect(ehDataIsoValida("2026-12-15")).toBe(true)
    })

    it.each([
      "2026-02-30",
      "15/12/2026",
      "2026-1-5",
      "2026-12-15T00:00:00Z",
      "",
    ])("recusa %j", (valor) => {
      expect(ehDataIsoValida(valor)).toBe(false)
    })
  })

  describe("dataConclusaoTarefaSchema", () => {
    it("aceita AAAA-MM-DD válido e recusa o resto", () => {
      expect(dataConclusaoTarefaSchema.safeParse("2026-12-15").success).toBe(
        true
      )
      expect(dataConclusaoTarefaSchema.safeParse("2026-13-01").success).toBe(
        false
      )
    })
  })

  describe("adicionarTarefaSchema", () => {
    it("aceita data nula", () => {
      const r = adicionarTarefaSchema.safeParse({
        clienteId: UUID_CLIENTE,
        tipoTarefaId: UUID_TIPO,
        dataConclusao: null,
      })
      expect(r.success).toBe(true)
    })

    it("aceita data AAAA-MM-DD", () => {
      const r = adicionarTarefaSchema.safeParse({
        clienteId: UUID_CLIENTE,
        tipoTarefaId: UUID_TIPO,
        dataConclusao: "2026-12-15",
      })
      expect(r.success).toBe(true)
    })

    it("recusa data de calendário inexistente", () => {
      const r = adicionarTarefaSchema.safeParse({
        clienteId: UUID_CLIENTE,
        tipoTarefaId: UUID_TIPO,
        dataConclusao: "2026-02-30",
      })
      expect(r.success).toBe(false)
    })

    it("recusa clienteId que não é uuid", () => {
      const r = adicionarTarefaSchema.safeParse({
        clienteId: "c1",
        tipoTarefaId: UUID_TIPO,
        dataConclusao: null,
      })
      expect(r.success).toBe(false)
    })

    it("recusa tipoTarefaId que não é uuid", () => {
      const r = adicionarTarefaSchema.safeParse({
        clienteId: UUID_CLIENTE,
        tipoTarefaId: "tipo1",
        dataConclusao: null,
      })
      expect(r.success).toBe(false)
    })
  })

  describe("atualizarDataTarefaSchema", () => {
    it("aceita data nula (voltar a tarefa para sem data)", () => {
      const r = atualizarDataTarefaSchema.safeParse({
        tarefaId: UUID_TAREFA,
        dataConclusao: null,
      })
      expect(r.success).toBe(true)
    })

    it("aceita data AAAA-MM-DD", () => {
      const r = atualizarDataTarefaSchema.safeParse({
        tarefaId: UUID_TAREFA,
        dataConclusao: "2026-12-15",
      })
      expect(r.success).toBe(true)
    })

    it.each(["", "2026-13-01"])("recusa a data %j", (dataConclusao) => {
      const r = atualizarDataTarefaSchema.safeParse({
        tarefaId: UUID_TAREFA,
        dataConclusao,
      })
      expect(r.success).toBe(false)
    })

    it("recusa tarefaId que não é uuid", () => {
      const r = atualizarDataTarefaSchema.safeParse({
        tarefaId: "t1",
        dataConclusao: "2026-12-15",
      })
      expect(r.success).toBe(false)
    })
  })

  describe("sem eco do valor enviado (LGPD)", () => {
    it("a recusa não repete o valor inventado nos issues do zod", () => {
      const r1 = adicionarTarefaSchema.safeParse({
        clienteId: VALOR_DISTINTIVO,
        tipoTarefaId: VALOR_DISTINTIVO,
        dataConclusao: VALOR_DISTINTIVO,
      })
      const r2 = atualizarDataTarefaSchema.safeParse({
        tarefaId: VALOR_DISTINTIVO,
        dataConclusao: VALOR_DISTINTIVO,
      })
      expect(r1.success).toBe(false)
      expect(r2.success).toBe(false)
      if (!r1.success) {
        expect(JSON.stringify(r1.error.issues)).not.toContain(VALOR_DISTINTIVO)
      }
      if (!r2.success) {
        expect(JSON.stringify(r2.error.issues)).not.toContain(VALOR_DISTINTIVO)
      }
    })
  })
})

describe("ações de tarefa validam antes do banco (Fase 34)", () => {
  beforeEach(() => {
    createClientSpy.mockReset()
    fromSpy.mockReset()
    updateSpy.mockReset()
    insertSpy.mockReset()
    eqSpy.mockReset()
    maybeSingleSpy.mockReset()
    singleSpy.mockReset()
    revalidateSpy.mockReset()
  })

  function nadaTocouNoBanco() {
    expect(createClientSpy).not.toHaveBeenCalled()
    expect(fromSpy).not.toHaveBeenCalled()
    expect(revalidateSpy).not.toHaveBeenCalled()
  }

  describe("recusa-adicionar", () => {
    it.each([
      ["clienteId fora do formato", "c1", UUID_TIPO, "2026-12-15"],
      ["tipoTarefaId fora do formato", UUID_CLIENTE, "tipo1", null],
      ["data de calendário inexistente", UUID_CLIENTE, UUID_TIPO, "2026-02-30"],
    ] as const)(
      "%s: generic, sem tocar no banco",
      async (_titulo, clienteId, tipoTarefaId, data) => {
        const resultado = await adicionarTarefa(clienteId, tipoTarefaId, data)

        expect(resultado).toEqual({ error: { code: "generic" } })
        nadaTocouNoBanco()
      }
    )
  })

  describe("recusa-atualizar", () => {
    it.each([
      ["tarefaId fora do formato", "t1", "2026-12-15"],
      ["data em formato brasileiro", UUID_TAREFA, "15/12/2026"],
    ] as const)(
      "%s: generic, sem tocar no banco",
      async (_titulo, tarefaId, data) => {
        const resultado = await atualizarDataTarefa(tarefaId, data)

        expect(resultado).toEqual({ error: { code: "generic" } })
        nadaTocouNoBanco()
      }
    )
  })

  it("sem-eco: a resposta de uma recusa não repete o valor enviado", async () => {
    const r1 = await adicionarTarefa(VALOR_DISTINTIVO, UUID_TIPO, null)
    const r2 = await atualizarDataTarefa(UUID_TAREFA, VALOR_DISTINTIVO)

    expect(JSON.stringify(r1)).not.toContain(VALOR_DISTINTIVO)
    expect(JSON.stringify(r2)).not.toContain(VALOR_DISTINTIVO)
    nadaTocouNoBanco()
  })

  describe("aceita-adicionar (o que a ficha já envia)", () => {
    it("com data AAAA-MM-DD grava exatamente as três chaves de hoje", async () => {
      singleSpy.mockResolvedValueOnce({ data: { id: UUID_TAREFA }, error: null })

      const resultado = await adicionarTarefa(
        UUID_CLIENTE,
        UUID_TIPO,
        "2026-12-15"
      )

      expect(resultado).toEqual({ data: { id: UUID_TAREFA } })
      expect(insertSpy).toHaveBeenCalledWith({
        cliente_id: UUID_CLIENTE,
        tipo_tarefa_id: UUID_TIPO,
        data_conclusao: "2026-12-15",
      })
      expect(revalidateSpy).toHaveBeenCalledWith("/clientes")
      expect(revalidateSpy).toHaveBeenCalledWith("/agenda-2")
    })

    it.each([["string vazia", ""], ["null", null], ["ausente", undefined]])(
      "data %s grava data_conclusao null (sem data)",
      async (_titulo, data) => {
        singleSpy.mockResolvedValueOnce({
          data: { id: UUID_TAREFA },
          error: null,
        })

        const resultado =
          data === undefined
            ? await adicionarTarefa(UUID_CLIENTE, UUID_TIPO)
            : await adicionarTarefa(UUID_CLIENTE, UUID_TIPO, data)

        expect(resultado).toEqual({ data: { id: UUID_TAREFA } })
        expect(insertSpy).toHaveBeenCalledWith({
          cliente_id: UUID_CLIENTE,
          tipo_tarefa_id: UUID_TIPO,
          data_conclusao: null,
        })
      }
    )
  })

  describe("aceita-atualizar (o que a ficha e a Agenda enviam)", () => {
    it("com data grava { data_conclusao } com eq('id')", async () => {
      maybeSingleSpy.mockResolvedValueOnce({
        data: { id: UUID_TAREFA },
        error: null,
      })

      const resultado = await atualizarDataTarefa(UUID_TAREFA, "2026-12-15")

      expect(resultado).toEqual({ data: { id: UUID_TAREFA } })
      expect(updateSpy).toHaveBeenCalledWith({ data_conclusao: "2026-12-15" })
      expect(eqSpy).toHaveBeenCalledWith("id", UUID_TAREFA)
    })

    it("com null grava { data_conclusao: null } (voltar a sem data)", async () => {
      maybeSingleSpy.mockResolvedValueOnce({
        data: { id: UUID_TAREFA },
        error: null,
      })

      const resultado = await atualizarDataTarefa(UUID_TAREFA, null)

      expect(resultado).toEqual({ data: { id: UUID_TAREFA } })
      expect(updateSpy).toHaveBeenCalledWith({ data_conclusao: null })
    })
  })

  it("rls-continua: banco com 0 linhas (id alheio) devolve nao_encontrada", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: null, error: null })

    const resultado = await atualizarDataTarefa(UUID_TAREFA, "2026-12-15")

    expect(resultado).toEqual({ error: { code: "nao_encontrada" } })
    expect(revalidateSpy).not.toHaveBeenCalled()
  })
})
