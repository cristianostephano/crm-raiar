import fs from "node:fs"
import path from "node:path"

import { describe, expect, it, vi } from "vitest"

// O import do módulo de leitura não executa nenhuma consulta; o mock abaixo
// só impede que o cliente do servidor (next/headers) seja carregado.
vi.mock("@/lib/supabase/server", () => ({}))

import { SELECT_TAREFAS_AGENDA2 } from "@/lib/supabase/queries/agenda2Tarefas"

/**
 * Quick 261103-j1v (P-11, B1 do checador) — prova ESTÁTICA do esquema usado
 * pelas leituras novas das tarefas. Só lê os arquivos supabase/migrations/
 * *.sql com fs/path: NENHUM cliente Supabase, NENHUMA variável de ambiente,
 * NENHUMA rede, NENHUMA leitura do banco real.
 *
 * Confere, a partir dos PRÓPRIOS textos de select: as tabelas existem; cada
 * coluna citada existe na tabela certa (create table ou alter table ... add
 * column); nenhuma migration remove/renomeia essas colunas ou tabelas; cada
 * embutido tem UMA ÚNICA chave estrangeira apontando para a tabela embutida
 * (sem ambiguidade); o valor 'encerrado' existe no tipo de status.
 *
 * RISCO RESIDUAL: isto NÃO prova a sintaxe exata aceita pelo PostgREST
 * (!inner, filtro em coluna embutida, or com and aninhado, contagem com
 * head) nem as permissões reais — a prova ao vivo é a conferência no Preview.
 */

const MIGRATIONS_DIR = path.join(process.cwd(), "supabase", "migrations")

/** Select da contagem do selo do menu (texto exato do contrato). */
const SELECT_CONTAGEM = "id, clientes!inner(responsavel, status_acompanhamento)"

const TABELAS = ["tarefas", "clientes", "tipos_tarefa", "profiles"] as const

type Tabela = {
  colunas: Set<string>
  /** coluna -> tabela referenciada (references / foreign key) */
  referencias: Map<string, string>
}

function lerMigrations(): string {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((nome) => nome.endsWith(".sql"))
    .sort()
    .map((nome) => fs.readFileSync(path.join(MIGRATIONS_DIR, nome), "utf8"))
    .map((sql) =>
      sql
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/--[^\n]*/g, "")
        .toLowerCase()
    )
    .join("\n;\n")
}

/** Parte `texto` em vírgulas de nível zero (ignora as dentro de parênteses). */
function dividirNoNivelZero(texto: string): string[] {
  const partes: string[] = []
  let profundidade = 0
  let atual = ""
  for (const ch of texto) {
    if (ch === "(") profundidade++
    if (ch === ")") profundidade--
    if (ch === "," && profundidade === 0) {
      partes.push(atual)
      atual = ""
    } else {
      atual += ch
    }
  }
  if (atual.trim() !== "") partes.push(atual)
  return partes.map((p) => p.trim()).filter(Boolean)
}

/** Devolve o texto entre o parêntese que abre em `inicio` e o seu par. */
function corpoEntreParenteses(texto: string, inicio: number): string {
  let profundidade = 0
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === "(") profundidade++
    if (texto[i] === ")") {
      profundidade--
      if (profundidade === 0) return texto.slice(inicio + 1, i)
    }
  }
  return texto.slice(inicio + 1)
}

function novaTabela(): Tabela {
  return { colunas: new Set(), referencias: new Map() }
}

function montarInventario(sql: string): {
  tabelas: Map<string, Tabela>
  removidas: string[]
} {
  const tabelas = new Map<string, Tabela>()
  const removidas: string[] = []
  const obter = (nome: string): Tabela => {
    let t = tabelas.get(nome)
    if (!t) {
      t = novaTabela()
      tabelas.set(nome, t)
    }
    return t
  }

  const reCreate = /create table\s+(?:if not exists\s+)?(?:public\.)?(\w+)\s*\(/g
  for (const m of sql.matchAll(reCreate)) {
    const nome = m[1]
    const inicioParen = (m.index ?? 0) + m[0].length - 1
    const corpo = corpoEntreParenteses(sql, inicioParen)
    const tabela = obter(nome)
    for (const def of dividirNoNivelZero(corpo)) {
      const primeira = def.split(/\s+/)[0]
      if (["constraint", "primary", "unique", "check", "foreign"].includes(primeira)) {
        const fk = def.match(/foreign key\s*\(\s*(\w+)\s*\)\s*references\s+(?:public\.)?(\w+)/)
        if (fk) tabela.referencias.set(fk[1], fk[2])
        continue
      }
      tabela.colunas.add(primeira)
      const ref = def.match(/references\s+(?:public\.)?(\w+)/)
      if (ref) tabela.referencias.set(primeira, ref[1])
    }
  }

  const reAlter = /alter table\s+(?:if exists\s+)?(?:only\s+)?(?:public\.)?(\w+)\s+([^;]*);/g
  for (const m of sql.matchAll(reAlter)) {
    const nome = m[1]
    const clausulas = m[2]
    const tabela = obter(nome)
    for (const clausula of dividirNoNivelZero(clausulas)) {
      const add = clausula.match(/^add column\s+(?:if not exists\s+)?(\w+)/)
      if (add) {
        tabela.colunas.add(add[1])
        const ref = clausula.match(/references\s+(?:public\.)?(\w+)/)
        if (ref) tabela.referencias.set(add[1], ref[1])
      }
      const fk = clausula.match(/foreign key\s*\(\s*(\w+)\s*\)\s*references\s+(?:public\.)?(\w+)/)
      if (fk) tabela.referencias.set(fk[1], fk[2])
      const drop = clausula.match(/^drop column\s+(?:if exists\s+)?(\w+)/)
      if (drop) removidas.push(`${nome}.${drop[1]} (drop column)`)
      const renCol = clausula.match(/^rename column\s+(\w+)/)
      if (renCol) removidas.push(`${nome}.${renCol[1]} (rename column)`)
      if (/^rename to\b/.test(clausula)) removidas.push(`${nome} (rename to)`)
    }
  }

  for (const m of sql.matchAll(/drop table\s+(?:if exists\s+)?(?:public\.)?(\w+)/g)) {
    removidas.push(`${m[1]} (drop table)`)
  }

  return { tabelas, removidas }
}

type NoSelect = {
  colunas: string[]
  embutidos: { nome: string; filho: NoSelect }[]
}

function lerSelect(texto: string): NoSelect {
  const no: NoSelect = { colunas: [], embutidos: [] }
  for (const parte of dividirNoNivelZero(texto)) {
    const abre = parte.indexOf("(")
    if (abre === -1) {
      no.colunas.push(parte)
      continue
    }
    const nome = parte.slice(0, abre).split("!")[0].trim()
    no.embutidos.push({ nome, filho: lerSelect(corpoEntreParenteses(parte, abre)) })
  }
  return no
}

const { tabelas, removidas } = montarInventario(lerMigrations())

function conferirNo(raiz: string, no: NoSelect, falhas: string[]): void {
  const tabela = tabelas.get(raiz)
  if (!tabela) {
    falhas.push(`tabela ausente: ${raiz}`)
    return
  }
  for (const coluna of no.colunas) {
    if (!tabela.colunas.has(coluna)) falhas.push(`coluna ausente: ${raiz}.${coluna}`)
  }
  for (const emb of no.embutidos) {
    if (!tabelas.has(emb.nome)) {
      falhas.push(`tabela embutida ausente: ${emb.nome} (a partir de ${raiz})`)
      continue
    }
    const fks = Array.from(tabela.referencias.entries()).filter(
      ([, alvo]) => alvo === emb.nome
    )
    if (fks.length !== 1) {
      falhas.push(
        `embutido ${raiz} -> ${emb.nome} precisa de exatamente 1 chave estrangeira, achou ${fks.length}`
      )
    }
    conferirNo(emb.nome, emb.filho, falhas)
  }
}

describe("esquema usado pelas leituras das tarefas (prova estática, só migrations)", () => {
  it("as quatro tabelas existem", () => {
    for (const nome of TABELAS) {
      expect(tabelas.has(nome), `tabela ausente: ${nome}`).toBe(true)
    }
  })

  it("select da Lista/calendário: toda tabela e coluna citada existe", () => {
    const falhas: string[] = []
    conferirNo("tarefas", lerSelect(SELECT_TAREFAS_AGENDA2), falhas)
    expect(falhas).toEqual([])
  })

  it("select da contagem do selo: toda tabela e coluna citada existe", () => {
    const falhas: string[] = []
    conferirNo("tarefas", lerSelect(SELECT_CONTAGEM), falhas)
    expect(falhas).toEqual([])
  })

  it("colunas filtradas existem: tarefas.concluida/data_conclusao, clientes.responsavel/status_acompanhamento", () => {
    for (const col of ["concluida", "data_conclusao", "concluida_em", "criado_em", "id"]) {
      expect(tabelas.get("tarefas")?.colunas.has(col), `tarefas.${col}`).toBe(true)
    }
    for (const col of ["responsavel", "status_acompanhamento"]) {
      expect(tabelas.get("clientes")?.colunas.has(col), `clientes.${col}`).toBe(true)
    }
  })

  it("nenhuma migration remove/renomeia as quatro tabelas nem suas colunas", () => {
    const atingidas = removidas.filter((r) =>
      TABELAS.some((t) => r === t || r.startsWith(`${t}.`) || r.startsWith(`${t} `))
    )
    expect(atingidas).toEqual([])
  })

  it("chaves estrangeiras sem ambiguidade", () => {
    const tarefas = tabelas.get("tarefas")
    const clientes = tabelas.get("clientes")
    const so = (t: Tabela | undefined, alvo: string) =>
      Array.from(t?.referencias.entries() ?? [])
        .filter(([, a]) => a === alvo)
        .map(([c]) => c)

    expect(so(tarefas, "clientes")).toEqual(["cliente_id"])
    expect(so(tarefas, "tipos_tarefa")).toEqual(["tipo_tarefa_id"])
    expect(so(clientes, "profiles")).toEqual(["responsavel"])
    expect(tabelas.get("profiles")?.colunas.has("nome")).toBe(true)
    expect(tabelas.get("profiles")?.colunas.has("sobrenome")).toBe(true)
  })

  it("o tipo status_acompanhamento_enum tem o valor 'encerrado'", () => {
    const sql = lerMigrations()
    expect(sql).toMatch(
      /alter type status_acompanhamento_enum add value (?:if not exists )?'encerrado'/
    )
  })
})

/**
 * Fase 34 — prova ESTÁTICA de isolamento das tarefas sem data. Cobre só o
 * lado estático do isolamento (vendedor A não lê/edita tarefa do vendedor B;
 * Supervisor lê o time): as regras de acesso de `tarefas` e a regra de leitura
 * de `clientes` continuam as da migration 0002 e nenhuma migration posterior
 * derruba, troca ou soma outra regra nelas. A prova AO VIVO só existe com
 * aprovação explícita do dono (decisão no checkpoint do 34-06), porque o
 * projeto de testes é o MESMO banco real. Só lê arquivos .sql — nenhum
 * cliente Supabase, nenhuma variável de ambiente, nenhuma rede.
 */
describe("isolamento das tarefas sem data (Fase 34, prova estática)", () => {
  const ARQUIVO_BASE = "0002_clientes_and_funil.sql"
  const REGRAS_TAREFAS = [
    "acesso a tarefas gated pelo cliente pai (select)",
    "acesso a tarefas gated pelo cliente pai (insert)",
    "acesso a tarefas gated pelo cliente pai (update)",
    "acesso a tarefas gated pelo cliente pai (delete)",
  ]
  const REGRA_LEITURA_CLIENTES = "vendedor ve os proprios clientes, supervisor ve todos"
  const DONO_OU_SUPERVISOR = "c.responsavel = (select auth.uid()) or is_supervisor()"

  /** Mesmo tratamento de `lerMigrations()`, mas por arquivo (ordenado por nome). */
  function lerMigrationsPorArquivo(): { nome: string; sql: string }[] {
    return fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((nome) => nome.endsWith(".sql"))
      .sort()
      .map((nome) => ({
        nome,
        sql: fs
          .readFileSync(path.join(MIGRATIONS_DIR, nome), "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/--[^\n]*/g, "")
          .toLowerCase(),
      }))
  }

  /** Toda `create policy` (arquivo + nome) cujo alvo bate com `alvo`. */
  function regrasCriadas(alvo: RegExp): { arquivo: string; nome: string }[] {
    const achadas: { arquivo: string; nome: string }[] = []
    for (const { nome: arquivo, sql } of lerMigrationsPorArquivo()) {
      const rx = new RegExp(
        `create\\s+policy\\s+(?:"([^"]+)"|(\\w+))\\s+on\\s+(?:public\\.)?${alvo.source}`,
        "g"
      )
      for (const m of sql.matchAll(rx)) {
        achadas.push({ arquivo, nome: m[1] ?? m[2] })
      }
    }
    return achadas
  }

  function posteriores(): { nome: string; sql: string }[] {
    return lerMigrationsPorArquivo().filter(({ nome }) => nome.slice(0, 4) > "0002")
  }

  function blocoDaRegra(sql: string, nomeRegra: string): string {
    const inicio = sql.indexOf(`create policy "${nomeRegra}"`)
    expect(inicio, `regra "${nomeRegra}" ausente`).toBeGreaterThanOrEqual(0)
    return sql.slice(inicio, sql.indexOf(";", inicio))
  }

  const base = () => lerMigrationsPorArquivo().find(({ nome }) => nome === ARQUIVO_BASE)

  it("a 0002 cria as quatro regras de tarefas gated pelo cliente pai (dono ou Supervisor)", () => {
    const sql = base()?.sql ?? ""
    expect(sql).not.toBe("")
    for (const regra of REGRAS_TAREFAS) {
      const bloco = blocoDaRegra(sql, regra)
      expect(bloco, regra).toMatch(/on\s+tarefas\b/)
      expect(bloco, regra).toContain(DONO_OU_SUPERVISOR)
    }
  })

  it("toda regra com alvo tarefas, em qualquer migration, está na 0002 com um dos quatro nomes", () => {
    const achadas = regrasCriadas(/tarefas\b/)

    // conjunto não vazio: o predicado não passa "de graça" se a busca não casar nada
    expect(achadas.map((r) => r.nome).sort()).toEqual(expect.arrayContaining([...REGRAS_TAREFAS]))
    for (const regra of achadas) {
      expect(regra.arquivo, regra.nome).toBe(ARQUIVO_BASE)
      expect(REGRAS_TAREFAS, regra.arquivo).toContain(regra.nome)
    }
  })

  it("nenhuma migration posterior à 0002 derruba/troca regra de tarefas nem desliga a RLS de tarefas/clientes", () => {
    for (const { nome, sql } of posteriores()) {
      expect(sql, `${nome}: drop policy em tarefas`).not.toMatch(
        /drop\s+policy\s+(?:if\s+exists\s+)?(?:"[^"]+"|\w+)\s+on\s+(?:public\.)?tarefas\b/
      )
      expect(sql, `${nome}: alter policy em tarefas`).not.toMatch(
        /alter\s+policy\s+(?:"[^"]+"|\w+)\s+on\s+(?:public\.)?tarefas\b/
      )
      expect(sql, `${nome}: disable RLS`).not.toMatch(
        /alter\s+table\s+(?:only\s+)?(?:public\.)?(?:tarefas|clientes)\s+disable\s+row\s+level\s+security/
      )
    }
  })

  it("a regra de leitura de clientes é a da 0002 e nenhuma migration a derruba, troca ou soma outra", () => {
    const sqlBase = base()?.sql ?? ""
    expect(sqlBase).toContain(`create policy "${REGRA_LEITURA_CLIENTES}"`)

    const leituras = regrasCriadas(/clientes\s+for\s+select\b/)
    // conjunto não vazio: a regra conhecida precisa ser encontrada pela busca
    expect(leituras.length).toBeGreaterThan(0)
    for (const regra of leituras) {
      expect(regra.arquivo, regra.nome).toBe(ARQUIVO_BASE)
      expect(regra.nome).toBe(REGRA_LEITURA_CLIENTES)
    }

    for (const { nome, sql } of posteriores()) {
      expect(sql, `${nome}: drop da regra de leitura`).not.toMatch(
        new RegExp(`drop\\s+policy\\s+(?:if\\s+exists\\s+)?"${REGRA_LEITURA_CLIENTES}"`)
      )
      expect(sql, `${nome}: alter da regra de leitura`).not.toMatch(
        new RegExp(`alter\\s+policy\\s+"${REGRA_LEITURA_CLIENTES}"`)
      )
    }
  })

  it("tarefas.data_conclusao é 'date' sem 'not null' e nenhuma migration a torna obrigatória (D-01)", () => {
    const sql = base()?.sql ?? ""
    const inicio = sql.search(/create\s+table\s+(?:public\.)?tarefas\s*\(/)
    expect(inicio).toBeGreaterThanOrEqual(0)
    const tabela = sql.slice(inicio, sql.indexOf(";", inicio))
    const coluna = tabela.match(/\bdata_conclusao\s+date\b([^,\n]*)/)
    expect(coluna, "coluna data_conclusao do tipo date").not.toBeNull()
    expect(coluna?.[1] ?? "").not.toContain("not null")

    for (const { nome, sql: conteudo } of lerMigrationsPorArquivo()) {
      expect(conteudo, nome).not.toMatch(/alter\s+column\s+data_conclusao\s+set\s+not\s+null/)
    }
  })

  it("o enum status_acompanhamento_enum da 0002 tem 'perdido' e nenhuma migration renomeia seus valores (D-06)", () => {
    const sql = base()?.sql ?? ""
    const inicio = sql.search(/create\s+type\s+status_acompanhamento_enum\s+as\s+enum\s*\(/)
    expect(inicio).toBeGreaterThanOrEqual(0)
    const enumeracao = sql.slice(inicio, sql.indexOf(";", inicio))
    expect(enumeracao).toContain("'perdido'")

    for (const { nome, sql: conteudo } of lerMigrationsPorArquivo()) {
      expect(conteudo, nome).not.toMatch(/alter\s+type\s+status_acompanhamento_enum\s+rename\s+value/)
    }
  })
})
