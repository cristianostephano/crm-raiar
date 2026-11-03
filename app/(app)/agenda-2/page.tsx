import { redirect } from "next/navigation"

import { Agenda2List } from "@/components/agenda2/Agenda2List"
import {
  getCategoriasAtivas,
  getProdutosAtivos,
} from "@/lib/supabase/queries/clientes"
import { createClient } from "@/lib/supabase/server"

/**
 * "/agenda-2" (AGD2-06/AGD2-07) — rota protegida, Server Component, dentro
 * do grupo de rotas `(app)` (guarda de sessão e menu lateral já vêm do
 * layout). Espelha `app/(app)/agenda/page.tsx`, simplificada: esta página só
 * precisa saber `isSupervisor` para decidir o que a tela mostra — quem
 * decide os DADOS é sempre a RLS.
 *
 * Quick 261103-j1v: a Agenda passa a mostrar as tarefas com data das fichas
 * dos clientes, e cada uma tem "Abrir ficha". A ficha exige catálogos, então a
 * página carrega (no molde de `app/(app)/ganhos/page.tsx`) categorias e
 * produtos ativos — listas de cadastro, NÃO dado pessoal — e, SÓ para o
 * Supervisor, os nomes da equipe (id, nome, sobrenome; ele já os vê em
 * Clientes e Ganhos). O Vendedor nunca recebe a lista da equipe (minimização
 * de dados — a decisão T-31-34 de não carregar a equipe aqui vale para ele).
 * Qualquer falha nessas leituras vira lista vazia: a Agenda nunca deixa de
 * abrir por causa da ficha.
 *
 * A leitura da Lista em si NÃO acontece aqui: roda no navegador, dentro de
 * `Agenda2List`, via Server Action (`getAgenda2Action`), porque o componente
 * precisa refazê-la ao trocar o filtro, clicar "Tentar novamente" ou
 * salvar/apagar/concluir/desmarcar um item.
 */
export default async function Agenda2Page() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  const isSupervisor = profile?.role === "supervisor"

  let categoriaOptions: { id: string; nome: string }[] = []
  let produtoOptions: { id: string; nome: string }[] = []
  try {
    const [categorias, produtos] = await Promise.all([
      getCategoriasAtivas(),
      getProdutosAtivos(),
    ])
    categoriaOptions = categorias
    produtoOptions = produtos
  } catch {
    // A Agenda abre mesmo assim; a ficha só fica sem as listas de escolha.
    categoriaOptions = []
    produtoOptions = []
  }

  let vendedorOptions: { id: string; nome: string }[] = []
  if (isSupervisor) {
    try {
      const { data: membros } = await supabase
        .from("profiles")
        .select("id, nome, sobrenome")
        .order("nome", { ascending: true })
      vendedorOptions = (membros ?? []).map((membro) => ({
        id: membro.id,
        nome: `${membro.nome} ${membro.sobrenome}`,
      }))
    } catch {
      vendedorOptions = []
    }
  }

  return (
    <div className="flex flex-1 flex-col p-6">
      <Agenda2List
        isSupervisor={isSupervisor}
        categoriaOptions={categoriaOptions}
        produtoOptions={produtoOptions}
        vendedorOptions={vendedorOptions}
      />
    </div>
  )
}
