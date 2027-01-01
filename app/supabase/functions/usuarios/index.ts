// Função do servidor para cadastrar, remover e trocar e-mail ou senha das pessoas.
// Só aqui existe a chave de administrador do Supabase (nunca vai para o navegador).
// Regras iguais às do aplicativo (src/lib/perm.ts):
// - equipe T2C: tudo, em qualquer empresa;
// - dono: qualquer pessoa da própria empresa (menos apagar a si mesmo);
// - gerente: só gerentes e vendedores da própria empresa;
// - vendedor: nada aqui (a própria senha ele troca em Meu perfil, direto no login).
// Sem bibliotecas externas: fala direto com o login (Auth) e com o banco (REST) do próprio Supabase.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const erro = (mensagem: string, status = 400) => resposta({ erro: mensagem }, status)

type Perfil = { id: string; empresa_id: string | null; cargo: string; ativo: boolean }
const CARGOS = ['dono', 'gerente', 'vendedor']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return erro('Use POST', 405)

  const url = Deno.env.get('SUPABASE_URL')!
  // Chave nova (secret, sb_secret_...) se existir; senão a antiga (service_role). A nova não é JWT: vai só no apikey.
  let chave = ''
  try {
    chave = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? ''
  } catch {
    /* sem chaves novas */
  }
  if (!chave) chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  if (!chave) return erro('Servidor sem chave configurada.', 500)
  const cab: Record<string, string> = { apikey: chave, 'Content-Type': 'application/json', ...(chave.startsWith('sb_') ? {} : { Authorization: `Bearer ${chave}` }) }
  const auth = async (caminho: string, metodo = 'GET', corpo?: unknown) => {
    const r = await fetch(`${url}/auth/v1${caminho}`, { method: metodo, headers: cab, body: corpo ? JSON.stringify(corpo) : undefined })
    const j = await r.json().catch(() => ({}))
    return r.ok ? { dados: j, erro: null as string | null } : { dados: null, erro: String(j.msg ?? j.message ?? j.error_description ?? j.error ?? r.status) }
  }
  const rest = async (caminho: string, metodo = 'GET', corpo?: unknown) => {
    const r = await fetch(`${url}/rest/v1${caminho}`, { method: metodo, headers: { ...cab, Prefer: 'return=representation' }, body: corpo ? JSON.stringify(corpo) : undefined })
    const j = await r.json().catch(() => null)
    return r.ok ? { dados: j, erro: null as string | null } : { dados: null, erro: String(j?.message ?? r.status) }
  }
  const adm = {
    usuario: async (id: string) => ((await rest(`/usuarios?id=eq.${encodeURIComponent(id)}&select=id,empresa_id,cargo,ativo`)).dados?.[0] ?? null) as Perfil | null,
    auditar: (linha: Record<string, unknown>) => rest('/auditoria', 'POST', linha),
  }

  // quem está pedindo
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const quem = await fetch(`${url}/auth/v1/user`, { headers: { apikey: chave, Authorization: `Bearer ${token}` } }) // confere o login de quem pediu
  const quemJ = quem.ok ? await quem.json() : null
  if (!quemJ?.id) return erro('Entre de novo.', 401)
  const eu = await adm.usuario(quemJ.id)
  if (!eu || !eu.ativo) return erro('Seu acesso está desativado.', 403)
  const t2c = eu.cargo === 'admin'

  let corpo: Record<string, unknown>
  try {
    corpo = await req.json()
  } catch {
    return erro('Pedido inválido.')
  }
  const acao = String(corpo.acao ?? '')

  /** Pode mexer numa pessoa com este cargo nesta empresa? */
  const podeMexer = (empresaId: string | null, cargo: string) => {
    if (t2c) return true
    if (!empresaId || empresaId !== eu.empresa_id) return false
    if (eu.cargo === 'dono') return CARGOS.includes(cargo)
    if (eu.cargo === 'gerente') return cargo === 'gerente' || cargo === 'vendedor'
    return false
  }
  const alvo = adm.usuario
  const jaExiste = (m: string) => /already|registered|exists|unique/i.test(m)

  if (acao === 'criar') {
    const email = String(corpo.email ?? '').trim().toLowerCase()
    const senha = String(corpo.senha ?? '')
    const cargo = String(corpo.cargo ?? 'vendedor')
    const empresaId = (corpo.empresaId as string | null) ?? null
    if (!/^\S+@\S+\.\S+$/.test(email)) return erro('E-mail inválido.')
    if (senha.length < 6) return erro('Senha com no mínimo 6 caracteres.')
    if (!CARGOS.includes(cargo) || !empresaId) return erro('Cargo ou empresa inválidos.')
    if (!podeMexer(empresaId, cargo)) return erro('Seu cargo não permite essa ação.', 403)
    const { dados: criado, erro: e1 } = await auth('/admin/users', 'POST', {
      ...(corpo.id ? { id: String(corpo.id) } : {}),
      email,
      password: senha,
      email_confirm: true,
      user_metadata: { nome: corpo.nome },
    })
    if (e1 || !criado?.id) return erro(jaExiste(e1 ?? '') ? 'Esse e-mail já tem conta no sistema.' : `Não deu para criar o acesso: ${e1}`)
    const perfil = {
      id: criado.id,
      empresa_id: empresaId,
      nome: String(corpo.nome ?? '').trim() || email,
      email,
      cargo,
      telefone: String(corpo.telefone ?? ''),
      meta_mensal: Number(corpo.metaMensal ?? 0),
      comissao: Number(corpo.comissao ?? 0),
      ativo: corpo.ativo !== false,
    }
    const { erro: e2 } = await rest('/usuarios', 'POST', perfil)
    if (e2) {
      await auth(`/admin/users/${criado.id}`, 'DELETE')
      return erro(`Não deu para salvar a pessoa: ${e2}`)
    }
    await adm.auditar({ empresa_id: empresaId, usuario_id: eu.id, acao: 'criou', entidade: 'usuarios', entidade_id: criado.id, resumo: perfil.nome })
    return resposta({ id: criado.id })
  }

  if (acao === 'senha' || acao === 'email' || acao === 'apagar') {
    const id = String(corpo.id ?? '')
    const a = await alvo(id)
    if (!a) return erro('Pessoa não encontrada.', 404)
    const proprio = a.id === eu.id
    if (!proprio && !podeMexer(a.empresa_id, a.cargo)) return erro('Seu cargo não permite essa ação.', 403)
    if (acao === 'senha') {
      const senha = String(corpo.senha ?? '')
      if (senha.length < 6) return erro('Senha com no mínimo 6 caracteres.')
      const { erro: e } = await auth(`/admin/users/${id}`, 'PUT', { password: senha })
      return e ? erro(e) : resposta({ ok: true })
    }
    if (acao === 'email') {
      const email = String(corpo.email ?? '').trim().toLowerCase()
      if (!/^\S+@\S+\.\S+$/.test(email)) return erro('E-mail inválido.')
      if (proprio && !t2c && !CARGOS.slice(0, 2).includes(eu.cargo)) return erro('Peça ao dono ou gerente para trocar seu e-mail.', 403)
      const { erro: e } = await auth(`/admin/users/${id}`, 'PUT', { email, email_confirm: true })
      if (e) return erro(jaExiste(e) ? 'Esse e-mail já tem conta no sistema.' : e)
      const { erro: e2 } = await rest(`/usuarios?id=eq.${id}`, 'PATCH', { email })
      return e2 ? erro(e2) : resposta({ ok: true })
    }
    // apagar
    if (proprio) return erro('Você não pode remover a si mesmo.')
    const { erro: e } = await auth(`/admin/users/${id}`, 'DELETE') // o perfil sai junto (on delete cascade)
    if (e) return erro(e)
    await adm.auditar({ empresa_id: a.empresa_id, usuario_id: eu.id, acao: 'apagou', entidade: 'usuarios', entidade_id: id, resumo: 'Pessoa removida' })
    return resposta({ ok: true })
  }

  if (acao === 'apagarEmpresa') {
    if (!t2c) return erro('Só a equipe T2C apaga empresas.', 403)
    const empresaId = String(corpo.empresaId ?? '')
    const { dados: pessoas } = await rest(`/usuarios?empresa_id=eq.${encodeURIComponent(empresaId)}&select=id`)
    for (const p of (pessoas ?? []) as { id: string }[]) await auth(`/admin/users/${p.id}`, 'DELETE')
    const { erro: e } = await rest(`/empresas?id=eq.${encodeURIComponent(empresaId)}`, 'DELETE') // o resto sai junto (on delete cascade)
    if (e) return erro(e)
    await adm.auditar({ empresa_id: null, usuario_id: eu.id, acao: 'apagou', entidade: 'empresas', entidade_id: empresaId, resumo: String(corpo.nome ?? 'Empresa apagada') })
    return resposta({ ok: true })
  }

  return erro('Ação desconhecida.')
})
