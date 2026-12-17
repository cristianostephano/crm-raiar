import { readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

import { ETAPAS } from "@/lib/funil/etapas"
import * as modulo from "@/lib/funil/sugestaoTarefa"
import {
  SUGERIR_TAREFA_NA_ETAPA_FINAL,
  deveSugerirTarefa,
} from "@/lib/funil/sugestaoTarefa"

const CAMINHO_FONTE = join(process.cwd(), "lib", "funil", "sugestaoTarefa.ts")

describe("deveSugerirTarefa (D-05, D-07, D-08)", () => {
  it("mesma-coluna: cartão que ficou na mesma etapa não sugere nada", () => {
    expect(
      deveSugerirTarefa({ origem: "conversa_comprador", destino: "conversa_comprador" }),
    ).toBe(false)
  })

  it("avanca: mover para a etapa seguinte sugere", () => {
    expect(
      deveSugerirTarefa({ origem: "aguardando_contato", destino: "conversa_comprador" }),
    ).toBe(true)
  })

  it("volta: mover para uma etapa anterior também sugere", () => {
    expect(
      deveSugerirTarefa({ origem: "aguardando_feedback", destino: "aguardando_data_reuniao" }),
    ).toBe(true)
  })

  it("sai-da-final: sair de 'Aguardando primeiro Pedido' sugere", () => {
    expect(
      deveSugerirTarefa({ origem: "primeira_venda", destino: "em_cadastro_produto" }),
    ).toBe(true)
  })

  it("entra-na-final (D-08): entrar em 'Aguardando primeiro Pedido' não sugere; a constante é a única chave dessa exceção", () => {
    const movimento = { origem: "em_cadastro_produto", destino: "primeira_venda" } as const
    expect(deveSugerirTarefa(movimento)).toBe(false)
    expect(deveSugerirTarefa(movimento, { naEtapaFinal: false })).toBe(false)
    expect(deveSugerirTarefa(movimento, { naEtapaFinal: true })).toBe(true)
  })

  it("todos-os-pares (D-07): qualquer par de etapas diferentes, exceto entrar na final, sugere — sem dado de papel na chamada", () => {
    let pares = 0
    for (const origem of ETAPAS) {
      for (const destino of ETAPAS) {
        if (origem.key === destino.key) continue
        if (destino.key === "primeira_venda") continue
        pares += 1
        expect(deveSugerirTarefa({ origem: origem.key, destino: destino.key })).toBe(true)
      }
    }
    // 7 etapas: 7*6 pares ordenados menos os 6 que terminam na etapa final.
    expect(pares).toBe(36)
  })

  it("sem-papel (D-07): a regra não recebe nem consulta o papel de quem moveu", () => {
    const texto = readFileSync(CAMINHO_FONTE, "utf8")
    expect(texto).not.toContain("callerRole")
    expect(texto).not.toContain('"supervisor"')
    expect(texto).not.toContain('"vendedor"')
    expect("SUGERIR_TAREFA_PARA_SUPERVISOR" in modulo).toBe(false)
  })

  it("constante (D-08): SUGERIR_TAREFA_NA_ETAPA_FINAL é false", () => {
    expect(SUGERIR_TAREFA_NA_ETAPA_FINAL).toBe(false)
  })

  it("pureza: o arquivo não importa next/*, react nem @/lib/supabase", () => {
    const linhasDeImport = readFileSync(CAMINHO_FONTE, "utf8")
      .split("\n")
      .filter((linha) => /^\s*import\b/.test(linha) || /\bfrom\s+["']/.test(linha))
    for (const linha of linhasDeImport) {
      expect(linha).not.toMatch(/["']next(\/|["'])/)
      expect(linha).not.toMatch(/["']react["']/)
      expect(linha).not.toContain("@/lib/supabase")
    }
  })
})
