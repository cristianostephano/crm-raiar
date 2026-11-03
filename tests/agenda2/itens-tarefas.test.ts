import { describe, expect, it } from "vitest"

import { filtrarPorVendedor } from "../../lib/agenda/itens"
import {
  agruparAgenda2,
  agruparPorDataAgenda2,
  ehTarefaDoCliente,
  estaAtrasadoAgenda2,
  existeItemParecido,
  idDoItemDeTarefa,
  itensDaListaAgenda2,
  LIMITE_DIAS_TAREFAS_ATRASADAS,
  limiteInferiorTarefasAbertas,
  mesclarAgenda2PorData,
  MSG_TAREFAS_NAO_CARREGARAM,
  PREFIXO_ID_TAREFA,
  ROTULO_TAREFA_DO_CLIENTE,
  vendedoresDaAgenda2,
  visivelNaListaAgenda2,
  type Agenda2Item,
} from "../../lib/agenda2/itens"

/**
 * Quick 261103-j1v — regra pura das tarefas da ficha na Agenda 2: item de
 * tarefa, mescla por data, limite de atraso e regras já existentes
 * aplicadas a itens de tarefa. Puro, sem Supabase, sem render. Relógio
 * fixado com o construtor numérico LOCAL — "hoje" = 2026-09-28 10:00.
 */

const NOW = new Date(2026, 8, 28, 10, 0)

function manual(overrides: Partial<Agenda2Item> = {}): Agenda2Item {
  return {
    id: "m-1",
    nomeCliente: "Cliente Manual",
    bairro: "Centro",
    data: "2026-09-28",
    concluido: false,
    atualizadoEm: "2026-09-28T13:00:00+00:00",
    oQueFazer: null,
    oQueFoiFeito: null,
    responsavel: "vendedor-a",
    responsavelNome: "Ana Vendedora",
    ...overrides,
  }
}

function tarefa(overrides: Partial<Agenda2Item> = {}): Agenda2Item {
  const tarefaId = overrides.id ? overrides.id.replace(PREFIXO_ID_TAREFA, "") : "t-1"
  return {
    id: idDoItemDeTarefa(tarefaId),
    nomeCliente: "Padaria Sol",
    bairro: "",
    data: "2026-09-28",
    concluido: false,
    atualizadoEm: "2026-09-28",
    oQueFazer: null,
    oQueFoiFeito: null,
    responsavel: "vendedor-a",
    responsavelNome: "Ana Vendedora",
    tarefa: { tarefaId, clienteId: "c-1", tipoNome: "Visitar" },
    ...overrides,
  }
}

describe("constantes e identidade do item de tarefa", () => {
  it("constantes: textos e limite fixos", () => {
    expect(ROTULO_TAREFA_DO_CLIENTE).toBe("Tarefa do cliente")
    expect(PREFIXO_ID_TAREFA).toBe("tarefa-")
    expect(MSG_TAREFAS_NAO_CARREGARAM).toBe("Tarefas do cliente não carregaram.")
    expect(LIMITE_DIAS_TAREFAS_ATRASADAS).toBe(90)
  })

  it("idDoItemDeTarefa: prefixa o uuid", () => {
    expect(idDoItemDeTarefa("abc")).toBe("tarefa-abc")
  })

  it("ehTarefaDoCliente: true com o campo tarefa, false sem ele", () => {
    expect(ehTarefaDoCliente(tarefa())).toBe(true)
    expect(ehTarefaDoCliente(manual())).toBe(false)
  })
})

describe("limiteInferiorTarefasAbertas", () => {
  it("90 dias antes do dia informado", () => {
    expect(limiteInferiorTarefasAbertas("2026-11-03")).toBe("2026-08-05")
  })

  it("virada de ano", () => {
    expect(limiteInferiorTarefasAbertas("2026-01-15")).toBe("2025-10-17")
  })
})

describe("mesclarAgenda2PorData", () => {
  it("intercala por data: manual 01-10, tarefa 01-11, manual 01-12", () => {
    const m1 = manual({ id: "m1", data: "2026-01-10" })
    const m2 = manual({ id: "m2", data: "2026-01-12" })
    const t1 = tarefa({ id: "tarefa-t1", data: "2026-01-11" })

    const resultado = mesclarAgenda2PorData([m1, m2], [t1])

    expect(resultado.map((i) => i.data)).toEqual([
      "2026-01-10",
      "2026-01-11",
      "2026-01-12",
    ])
    expect(resultado.map((i) => i.id)).toEqual(["m1", "tarefa-t1", "m2"])
  })

  it("mesmo dia: manuais antes, na ordem de entrada; tarefas mantêm a ordem", () => {
    const m1 = manual({ id: "m1", data: "2026-01-10" })
    const m2 = manual({ id: "m2", data: "2026-01-10" })
    const t1 = tarefa({ id: "tarefa-t1", data: "2026-01-10" })
    const t2 = tarefa({ id: "tarefa-t2", data: "2026-01-10" })

    const resultado = mesclarAgenda2PorData([m1, m2], [t1, t2])

    expect(resultado.map((i) => i.id)).toEqual(["m1", "m2", "tarefa-t1", "tarefa-t2"])
  })

  it("não reordena cada fonte: ordem relativa de entrada preservada", () => {
    const t1 = tarefa({ id: "tarefa-t1", data: "2026-01-10" })
    const t2 = tarefa({ id: "tarefa-t2", data: "2026-01-10" })
    const t3 = tarefa({ id: "tarefa-t3", data: "2026-01-20" })
    const m1 = manual({ id: "m1", data: "2026-01-15" })

    const resultado = mesclarAgenda2PorData([m1], [t1, t2, t3])

    expect(resultado.map((i) => i.id)).toEqual(["tarefa-t1", "tarefa-t2", "m1", "tarefa-t3"])
  })

  it("listas vazias dos dois lados", () => {
    expect(mesclarAgenda2PorData([], [])).toEqual([])
    const m = manual({ id: "m1" })
    const t = tarefa({ id: "tarefa-t1" })
    expect(mesclarAgenda2PorData([m], [])).toEqual([m])
    expect(mesclarAgenda2PorData([], [t])).toEqual([t])
  })

  it("tamanho = soma, ids sem repetição, entradas não mudam", () => {
    const manuais = [
      manual({ id: "m1", data: "2026-01-10" }),
      manual({ id: "m2", data: "2026-01-12" }),
      manual({ id: "m3", data: "2026-01-12" }),
    ]
    const tarefas = [
      tarefa({ id: "tarefa-t1", data: "2026-01-09" }),
      tarefa({ id: "tarefa-t2", data: "2026-01-12" }),
    ]
    const copiaManuais = [...manuais]
    const copiaTarefas = [...tarefas]

    const resultado = mesclarAgenda2PorData(manuais, tarefas)

    expect(resultado).toHaveLength(5)
    expect(new Set(resultado.map((i) => i.id)).size).toBe(5)
    expect(manuais).toEqual(copiaManuais)
    expect(tarefas).toEqual(copiaTarefas)
    expect(manuais).toHaveLength(3)
    expect(tarefas).toHaveLength(2)
  })
})

describe("regras existentes aplicadas a tarefas", () => {
  it("tarefa aberta de data passada: atrasada e no bucket atrasado", () => {
    const t = tarefa({ data: "2026-09-20" })
    expect(estaAtrasadoAgenda2(t, NOW)).toBe(true)
    expect(agruparAgenda2([t], NOW).atrasado).toEqual([t])
  })

  it("tarefa concluída nunca é atrasada", () => {
    expect(estaAtrasadoAgenda2(tarefa({ data: "2026-09-20", concluido: true }), NOW)).toBe(
      false
    )
  })

  it("concluída de data passada: visível na Lista só se atualizadoEm é hoje", () => {
    const antiga = tarefa({
      data: "2026-09-20",
      concluido: true,
      atualizadoEm: "2026-09-25T13:00:00+00:00",
    })
    const hoje = tarefa({
      id: "tarefa-t2",
      data: "2026-09-20",
      concluido: true,
      atualizadoEm: "2026-09-28T13:00:00+00:00",
    })

    expect(visivelNaListaAgenda2(antiga, NOW)).toBe(false)
    expect(visivelNaListaAgenda2(hoje, NOW)).toBe(true)
    expect(itensDaListaAgenda2([antiga, hoje], NOW)).toEqual([hoje])
  })

  it("agruparPorDataAgenda2 põe a tarefa no seu dia", () => {
    const t = tarefa({ data: "2026-09-30" })
    const porData = agruparPorDataAgenda2([t, manual({ data: "2026-09-28" })])
    expect(porData.get("2026-09-30")).toEqual([t])
  })

  it("vendedoresDaAgenda2 inclui vendedor que só tem tarefas", () => {
    const t = tarefa({ responsavel: "vendedor-z", responsavelNome: "Zeca Tarefeiro" })
    expect(vendedoresDaAgenda2([manual(), t])).toEqual([
      { id: "vendedor-a", nome: "Ana Vendedora" },
      { id: "vendedor-z", nome: "Zeca Tarefeiro" },
    ])
  })

  it("filtrarPorVendedor estreita tarefas pelo responsavel", () => {
    const ta = tarefa({ id: "tarefa-ta", responsavel: "vendedor-a" })
    const tb = tarefa({ id: "tarefa-tb", responsavel: "vendedor-b" })
    expect(filtrarPorVendedor([ta, tb], "vendedor-b")).toEqual([tb])
  })
})

describe("existeItemParecido com item de tarefa (P-10)", () => {
  const t = tarefa({ nomeCliente: "Padaria Sol", data: "2026-09-28" })

  it("nome exibido igual (caixa e espaços) na mesma data: true", () => {
    expect(
      existeItemParecido([t], { nomeCliente: "  padaria  SOL ", data: "2026-09-28" })
    ).toBe(true)
  })

  it("mesmo nome em outra data: false", () => {
    expect(
      existeItemParecido([t], { nomeCliente: "Padaria Sol", data: "2026-09-29" })
    ).toBe(false)
  })

  it("razão social do mesmo cliente (nome exibido é o fantasia): false", () => {
    expect(
      existeItemParecido([t], {
        nomeCliente: "Sol Alimentos LTDA",
        data: "2026-09-28",
      })
    ).toBe(false)
  })
})
