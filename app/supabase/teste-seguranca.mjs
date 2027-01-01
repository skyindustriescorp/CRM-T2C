// Teste de segurança do banco de verdade. Rodar contra um projeto de TESTE (ele cria empresas e pessoas):
//   SUPABASE_URL=... SUPABASE_PUBLISHABLE_KEY=... ADMIN_EMAIL=... ADMIN_SENHA=... node supabase/teste-seguranca.mjs
// Se qualquer linha sair FALHA, não publique.
import { createClient } from '@supabase/supabase-js'
const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321', AN = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY
let falhas = 0
const ok = (c, m) => { if (!c) falhas++; console.log((c ? 'OK  ' : 'FALHA ') + m) }
const cli = async (email, senha) => { const c = createClient(URL, AN, { auth: { persistSession: false } }); const { error } = await c.auth.signInWithPassword({ email, password: senha }); if (error) throw new Error(email + ': ' + error.message); return c }
const fn = (c, corpo) => c.functions.invoke('usuarios', { body: corpo })
const anon = createClient(URL, AN, { auth: { persistSession: false } })
const adm = await cli(process.env.ADMIN_EMAIL ?? 'admin@t2c.teste', process.env.ADMIN_SENHA ?? 'senhaforte1')
// prepara: 2 empresas
const A = crypto.randomUUID(), Bid = crypto.randomUUID()
await adm.from('empresas').insert([{ id: A, nome: 'Empresa A', slug: 'empresa-a' }, { id: Bid, nome: 'Empresa B', slug: 'empresa-b' }])
for (const [emp, email, cargo] of [[A, 'donoa@t.teste', 'dono'], [A, 'gera@t.teste', 'gerente'], [A, 'venda@t.teste', 'vendedor'], [A, 'vendb2@t.teste', 'vendedor'], [Bid, 'donob@t.teste', 'dono']]) {
  const { data, error } = await fn(adm, { acao: 'criar', empresaId: emp, email, senha: 'senha123', cargo, nome: email })
  if (error || data?.erro) console.log('criar falhou', email, data?.erro ?? error?.message)
}
const donoA = await cli('donoa@t.teste', 'senha123'), gerA = await cli('gera@t.teste', 'senha123'), vendA = await cli('venda@t.teste', 'senha123'), vend2 = await cli('vendb2@t.teste', 'senha123'), donoB = await cli('donob@t.teste', 'senha123')
const id = async (c) => (await c.auth.getUser()).data.user.id
const [uDonoA, uVendA, uVend2] = [await id(donoA), await id(vendA), await id(vend2)]

// anônimo
ok(((await anon.from('empresas').select('*')).data ?? []).length === 0, 'sem login não lê empresas')
ok((await anon.rpc('empresa_publica', { p_slug: 'empresa-a' })).data?.[0]?.nome === 'Empresa A', 'sem login só descobre o nome pelo endereço')
ok(((await anon.from('usuarios').select('*')).data ?? []).length === 0, 'sem login não lê pessoas')

// isolamento
const c1 = crypto.randomUUID()
ok(!(await donoA.from('contatos').insert({ id: c1, empresa_id: A, nome: 'Cliente A' })).error, 'dono A cria contato na A')
ok(!!(await donoA.from('contatos').insert({ empresa_id: Bid, nome: 'Invasor' })).error, 'dono A NÃO cria contato na B')
ok(((await donoB.from('contatos').select('*')).data ?? []).length === 0, 'dono B não vê contatos da A')
ok(((await donoB.from('usuarios').select('*')).data ?? []).every((u) => u.empresa_id === Bid), 'dono B só vê a própria equipe')
const up = await donoB.from('contatos').update({ nome: 'x' }, { count: 'exact' }).eq('id', c1)
ok(up.count === 0, 'dono B não edita contato da A')
const mv = await donoA.from('contatos').update({ empresa_id: Bid }).eq('id', c1)
ok(!!mv.error, 'ninguém muda registro de empresa')

// campos travados
await donoA.from('empresas').update({ plano: 'Completo', ativo: false, slug: 'outro', nome: 'Empresa A2' }).eq('id', A)
const e = (await adm.from('empresas').select('*').eq('id', A).single()).data
ok(e.nome === 'Empresa A2' && e.plano === 'Essencial' && e.ativo === true && e.slug === 'empresa-a', 'dono muda nome mas não plano, suspensão nem endereço')
ok(((await gerA.from('empresas').update({ nome: 'G' }, { count: 'exact' }).eq('id', A)).count ?? 0) === 0, 'gerente não edita a empresa')

// pessoas
await vendA.from('usuarios').update({ cargo: 'dono', meta_mensal: 999, nome: 'Vend A' }).eq('id', uVendA)
const va = (await adm.from('usuarios').select('*').eq('id', uVendA).single()).data
ok(va.cargo === 'vendedor' && Number(va.meta_mensal) === 0 && va.nome === 'Vend A', 'vendedor muda o próprio nome mas não se promove nem mexe na meta')
ok(((await gerA.from('usuarios').update({ nome: 'x' }, { count: 'exact' }).eq('id', uDonoA)).count ?? 0) === 0, 'gerente não edita o dono')
ok(!!(await gerA.from('usuarios').update({ cargo: 'dono' }).eq('id', uVendA)).error || (await adm.from('usuarios').select('cargo').eq('id', uVendA).single()).data.cargo !== 'dono', 'gerente não promove ninguém a dono')
ok(!!(await donoA.from('usuarios').insert({ id: crypto.randomUUID(), empresa_id: A, nome: 'x', email: 'x@x.x', cargo: 'vendedor' })).error, 'ninguém cria pessoa direto na tabela (só pela função)')
ok((await fn(vendA, { acao: 'criar', empresaId: A, email: 'z@t.teste', senha: 'senha123', cargo: 'vendedor' })).error != null, 'vendedor não cadastra pessoas pela função')
ok((await fn(gerA, { acao: 'criar', empresaId: A, email: 'z2@t.teste', senha: 'senha123', cargo: 'dono' })).error != null, 'gerente não cadastra dono')
ok((await fn(donoB, { acao: 'criar', empresaId: A, email: 'z3@t.teste', senha: 'senha123', cargo: 'vendedor' })).error != null, 'dono B não cadastra na empresa A')
ok((await fn(donoB, { acao: 'apagar', id: uVendA })).error != null, 'dono B não remove pessoa da A')
ok((await fn(donoB, { acao: 'senha', id: uVendA, senha: 'hackeado1' })).error != null, 'dono B não troca senha de pessoa da A')
ok((await fn(donoA, { acao: 'apagarEmpresa', empresaId: Bid })).error != null, 'dono não apaga empresa')
ok(!(await fn(donoA, { acao: 'senha', id: uVendA, senha: 'nova1234' })).error, 'dono A troca senha da vendedora')
ok(!!(await cli('venda@t.teste', 'nova1234')), 'vendedora entra com a senha nova')

// vendedor só vê o dele
const p1 = crypto.randomUUID()
await donoA.from('produtos').insert({ id: p1, empresa_id: A, nome: 'Prod', estoque: 5 })
await donoA.from('vendas').insert({ empresa_id: A, numero: 1, vendedor_id: uDonoA, itens: [] })
await vend2.from('vendas').insert({ empresa_id: A, numero: 2, vendedor_id: uVend2, itens: [] })
ok(((await vend2.from('vendas').select('*')).data ?? []).length === 1, 'vendedor só vê as próprias vendas')
ok(!!(await vend2.from('vendas').insert({ empresa_id: A, numero: 3, vendedor_id: uDonoA, itens: [] })).error, 'vendedor não registra venda em nome de outro')
ok(((await vend2.from('produtos').update({ estoque: 999 }, { count: 'exact' }).eq('id', p1)).count ?? 0) === 0, 'vendedor não mexe no estoque direto')
await vend2.rpc('ajustar_estoque', { p_itens: [{ produtoId: p1, delta: -2 }], p_motivo: 'Venda #2' })
ok(Number((await adm.from('produtos').select('estoque').eq('id', p1)).data?.[0]?.estoque ?? (await donoA.from('produtos').select('estoque').eq('id', p1).single()).data.estoque) === 3, 'venda baixa estoque pela regra do sistema')
ok(((await vend2.from('movimentos').select('*')).data ?? []).length === 0, 'vendedor não vê movimentos de estoque')
await donoB.rpc('ajustar_estoque', { p_itens: [{ produtoId: p1, delta: -1 }], p_motivo: 'x' })
ok(Number((await donoA.from('produtos').select('estoque').eq('id', p1).single()).data.estoque) === 3, 'dono B não mexe no estoque da A')
ok(((await vend2.from('contatos').delete({ count: 'exact' }).eq('id', c1)).count ?? 0) === 0, 'vendedor não apaga nada')

// suporte
ok(((await adm.from('contatos').select('*')).data ?? []).length === 0, 'T2C sem modo suporte não vê dados das empresas')
await adm.rpc('abrir_suporte', { p_empresa: A })
ok(((await adm.from('contatos').select('*')).data ?? []).length === 1, 'T2C em modo suporte vê a empresa aberta')
ok(((await adm.from('auditoria').select('*').eq('entidade', 'suporte')).data ?? []).length >= 1, 'suporte fica registrado no histórico')
ok(!!(await donoA.rpc('abrir_suporte', { p_empresa: Bid })).error, 'só a T2C abre modo suporte')
await adm.rpc('abrir_suporte', { p_empresa: null })
// suspensão
await adm.from('empresas').update({ ativo: false }).eq('id', A)
ok(((await donoA.from('contatos').select('*')).data ?? []).length === 0, 'empresa suspensa não lê mais nada')
await adm.from('empresas').update({ ativo: true }).eq('id', A)
ok(((await donoA.from('contatos').select('*')).data ?? []).length === 1, 'reativada volta a ler')
process.exit(falhas ? 1 : 0)
