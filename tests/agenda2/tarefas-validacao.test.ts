import { describe, expect, it } from "vitest"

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
