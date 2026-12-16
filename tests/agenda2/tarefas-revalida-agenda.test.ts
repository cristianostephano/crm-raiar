import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * Quick 261103-j1v (D-03, P-06) — prova com dublê de que `toggleTarefa` (a
 * MESMA ação que a ficha usa e que a Agenda passa a chamar) grava exatamente
 * `{ concluida }` em `tarefas`, nunca escreve em `historico` (o histórico
 * vem só do gatilho do banco) e agora também revalida "/agenda-2"; e que as
 * outras três escritas da ficha também revalidam "/agenda-2". Nenhum acesso
 * ao banco real.
 */
const {
  fromSpy,
  updateSpy,
  insertSpy,
  deleteSpy,
  eqSpy,
  maybeSingleSpy,
  singleSpy,
  revalidateSpy,
} = vi.hoisted(() => ({
  fromSpy: vi.fn(),
  updateSpy: vi.fn(),
  insertSpy: vi.fn(),
  deleteSpy: vi.fn(),
  eqSpy: vi.fn(),
  maybeSingleSpy: vi.fn(),
  singleSpy: vi.fn(),
  revalidateSpy: vi.fn(),
}))

vi.mock("next/cache", () => ({ revalidatePath: revalidateSpy }))

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (tabela: string) => {
      fromSpy(tabela)
      const aposEq = {
        eq: (campo: string, valor: unknown) => {
          eqSpy(campo, valor)
          return { select: () => ({ maybeSingle: maybeSingleSpy }) }
        },
      }
      return {
        update: (valores: Record<string, unknown>) => {
          updateSpy(valores)
          return aposEq
        },
        delete: () => {
          deleteSpy()
          return aposEq
        },
        insert: (valores: Record<string, unknown>) => {
          insertSpy(valores)
          return { select: () => ({ single: singleSpy }) }
        },
      }
    },
  }),
}))

import {
  adicionarTarefa,
  atualizarDataTarefa,
  removerTarefa,
  toggleTarefa,
} from "@/app/actions/tarefas"

// Fase 34 (34-02): adicionarTarefa/atualizarDataTarefa agora recusam id que não
// é uuid antes do banco, então os casos dessas duas ações usam uuids
// inventados (mudança de propósito; toggle/remover seguem com "t1").
const UUID_CLIENTE = "3f1c2a4e-8b7d-4c1a-9e2f-6a5b4c3d2e1f"
const UUID_TIPO = "7a9d1b2c-5e4f-4a3b-8c2d-1e0f9a8b7c6d"
const UUID_TAREFA = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"

beforeEach(() => {
  fromSpy.mockReset()
  updateSpy.mockReset()
  insertSpy.mockReset()
  deleteSpy.mockReset()
  eqSpy.mockReset()
  maybeSingleSpy.mockReset()
  singleSpy.mockReset()
  revalidateSpy.mockReset()
})

describe("toggleTarefa (mesmo caminho da ficha)", () => {
  it("concluir: update exatamente { concluida: true }, eq('id'), só a tabela tarefas, revalida /clientes e /agenda-2", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: { id: "t1" }, error: null })

    const resultado = await toggleTarefa("t1", true)

    expect(resultado).toEqual({ data: { id: "t1" } })
    expect(fromSpy.mock.calls).toEqual([["tarefas"]])
    expect(updateSpy).toHaveBeenCalledWith({ concluida: true })
    expect(eqSpy).toHaveBeenCalledWith("id", "t1")
    expect(fromSpy).not.toHaveBeenCalledWith("historico")
    expect(revalidateSpy).toHaveBeenCalledWith("/clientes")
    expect(revalidateSpy).toHaveBeenCalledWith("/agenda-2")
  })

  it("desmarcar: update exatamente { concluida: false }", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: { id: "t1" }, error: null })

    await toggleTarefa("t1", false)

    expect(updateSpy).toHaveBeenCalledWith({ concluida: false })
  })

  it("erro do banco: generic e não revalida", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: null, error: { message: "x" } })

    const resultado = await toggleTarefa("t1", true)

    expect(resultado).toEqual({ error: { code: "generic" } })
    expect(revalidateSpy).not.toHaveBeenCalled()
  })

  it("zero linhas: nao_encontrada e não revalida", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: null, error: null })

    const resultado = await toggleTarefa("t1", true)

    expect(resultado).toEqual({ error: { code: "nao_encontrada" } })
    expect(revalidateSpy).not.toHaveBeenCalled()
  })
})

describe("as outras escritas da ficha também revalidam /agenda-2", () => {
  it("adicionarTarefa", async () => {
    singleSpy.mockResolvedValueOnce({ data: { id: "t9" }, error: null })

    await adicionarTarefa(UUID_CLIENTE, UUID_TIPO, "2026-11-05")

    expect(revalidateSpy).toHaveBeenCalledWith("/clientes")
    expect(revalidateSpy).toHaveBeenCalledWith("/agenda-2")
  })

  it("atualizarDataTarefa", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: { id: "t1" }, error: null })

    await atualizarDataTarefa(UUID_TAREFA, "2026-11-06")

    expect(revalidateSpy).toHaveBeenCalledWith("/clientes")
    expect(revalidateSpy).toHaveBeenCalledWith("/agenda-2")
  })

  it("removerTarefa", async () => {
    maybeSingleSpy.mockResolvedValueOnce({ data: { id: "t1" }, error: null })

    await removerTarefa("t1")

    expect(revalidateSpy).toHaveBeenCalledWith("/clientes")
    expect(revalidateSpy).toHaveBeenCalledWith("/agenda-2")
  })
})
