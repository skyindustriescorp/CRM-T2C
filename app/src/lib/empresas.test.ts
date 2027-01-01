// Endereço por empresa, cadastro de empresas pela T2C e de funcionários pela empresa.
import { beforeAll, describe, expect, it } from 'vitest'
import { erroSlug, gerarSlug, slugLivre } from './endereco'

beforeAll(() => {
  const mem = new Map<string, string>()
  ;(globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  }
})

async function setup() {
  const { db, hashSenha } = await import('./db')
  const login = (email: string, senha = 'demo123') => {
    const u = db.autenticar(email, senha)
    if (!u) throw new Error('login falhou: ' + email)
    return { usuarioId: u.id, empresaId: u.empresaId }
  }
  return { db, hashSenha, login }
}

describe('endereço da empresa', () => {
  it('gera apelido sem acento nem espaço', () => {
    expect(gerarSlug('Casa Aurora Móveis')).toBe('casa-aurora-moveis')
    expect(gerarSlug('  Pão & Café — Centro! ')).toBe('pao-e-cafe-centro')
  })
  it('recusa apelido curto, reservado, com caractere inválido ou repetido', () => {
    expect(erroSlug('ab', [])).toBeTruthy()
    expect(erroSlug('admin', [])).toBeTruthy()
    expect(erroSlug('Casa Aurora', [])).toBeTruthy()
    expect(erroSlug('casa--aurora', [])).toBeTruthy()
    expect(erroSlug('casa-aurora', ['casa-aurora'])).toBeTruthy()
    expect(erroSlug('casa-aurora', [])).toBeNull()
  })
  it('sugere um apelido livre quando já existe', () => {
    expect(slugLivre('Casa Aurora', ['casa-aurora'])).toBe('casa-aurora-2')
  })
  it('as empresas de exemplo têm endereço próprio', async () => {
    const { db } = await setup()
    expect(db.empresaPublica('casa-aurora')?.nome).toBe('Casa Aurora Móveis')
    expect(db.empresaPublica('vertice-academia')?.nome).toBe('Vértice Academia')
    expect(db.empresaPublica('nao-existe')).toBeNull()
    // a página de login só fica sabendo do nome, não do resto
    expect(Object.keys(db.empresaPublica('casa-aurora')!).sort()).toEqual(['ativo', 'id', 'nome', 'slug'])
  })
})

describe('T2C cadastra empresas', () => {
  it('cria, edita, não aceita endereço repetido e apaga tudo da empresa', async () => {
    const { db, hashSenha, login } = await setup()
    const t2c = login('admin@t2c.demo')
    expect(() => db.criar('empresas', t2c, { nome: 'Outra', slug: 'casa-aurora', segmento: '', cidade: '', whatsapp: '', plano: 'Essencial', ativo: true })).toThrow(/Já existe/)
    const e = db.criar('empresas', t2c, { nome: 'Padaria Sol', slug: 'padaria-sol', segmento: 'Padaria', cidade: 'Recife', whatsapp: '', plano: 'Essencial', ativo: true })
    db.criar('usuarios', t2c, { empresaId: e.id, nome: 'Ana', email: 'ana@sol.demo', senhaHash: hashSenha('segredo1'), cargo: 'dono', telefone: '', metaMensal: 0, comissao: 0, ativo: true })
    expect(db.empresaPublica('padaria-sol')?.id).toBe(e.id)

    const ana = login('ana@sol.demo', 'segredo1')
    expect(ana.empresaId).toBe(e.id)
    db.criar('contatos', ana, { empresaId: e.id, nome: 'Cliente 1', telefone: '', email: '', origem: 'WhatsApp', tags: [], responsavelId: null, observacoes: '', ultimoContato: null } as never)

    db.editar('empresas', t2c, e.id, { slug: 'padaria-sol-recife' })
    expect(db.empresaPublica('padaria-sol')).toBeNull()
    expect(db.empresaPublica('padaria-sol-recife')?.id).toBe(e.id)

    db.apagarEmpresa(t2c, e.id)
    expect(db.empresaPublica('padaria-sol-recife')).toBeNull()
    expect(db.autenticar('ana@sol.demo', 'segredo1')).toBeNull()
  })
  it('dono não muda plano, suspensão nem endereço da própria empresa', async () => {
    const { db, login } = await setup()
    const marina = login('marina@aurora.demo')
    const antes = db.obter('empresas', marina, marina.empresaId!)!
    db.editar('empresas', marina, antes.id, { nome: 'Casa Aurora', plano: 'Essencial', ativo: false, slug: 'outra-coisa' })
    const depois = db.obter('empresas', marina, antes.id)!
    expect(depois.nome).toBe('Casa Aurora')
    expect(depois.plano).toBe(antes.plano)
    expect(depois.ativo).toBe(true)
    expect(depois.slug).toBe('casa-aurora')
    db.editar('empresas', marina, antes.id, { nome: antes.nome })
  })
  it('só a T2C apaga empresa', async () => {
    const { db, login } = await setup()
    const marina = login('marina@aurora.demo')
    expect(() => db.apagarEmpresa(marina, marina.empresaId!)).toThrow()
  })
})

describe('empresa cadastra funcionários', () => {
  it('dono cria, edita e remove; a pessoa só entra na própria empresa', async () => {
    const { db, hashSenha, login } = await setup()
    const marina = login('marina@aurora.demo')
    const u = db.criar('usuarios', marina, { empresaId: 'emp-2', nome: 'Nova Vendedora', email: 'nova@aurora.demo', senhaHash: hashSenha('abc123'), cargo: 'vendedor', telefone: '', metaMensal: 1000, comissao: 2, ativo: true })
    expect(u.empresaId).toBe(marina.empresaId) // não dá para cadastrar em outra empresa
    db.editar('usuarios', marina, u.id, { metaMensal: 2000, empresaId: 'emp-2' } as never)
    expect(db.usuario(u.id)?.metaMensal).toBe(2000)
    expect(db.usuario(u.id)?.empresaId).toBe(marina.empresaId)
    db.editar('usuarios', marina, u.id, { ativo: false })
    expect(db.autenticar('nova@aurora.demo', 'abc123')).toBeNull()
    db.apagar('usuarios', marina, u.id)
    expect(db.usuario(u.id)).toBeUndefined()
  })
  it('não aceita e-mail que já tem conta em outra empresa', async () => {
    const { db, hashSenha, login } = await setup()
    const marina = login('marina@aurora.demo')
    expect(() => db.criar('usuarios', marina, { empresaId: null, nome: 'X', email: 'carlos@vertice.demo', senhaHash: hashSenha('abc123'), cargo: 'vendedor', telefone: '', metaMensal: 0, comissao: 0, ativo: true })).toThrow(/já tem conta/)
  })
  it('gerente não mexe no dono e vendedor não cadastra ninguém', async () => {
    const { db, hashSenha, login } = await setup()
    const rafael = login('rafael@aurora.demo')
    const marina = db.listar('usuarios', rafael).find((x) => x.cargo === 'dono')!
    expect(() => db.editar('usuarios', rafael, marina.id, { nome: 'x' })).toThrow()
    expect(() => db.apagar('usuarios', rafael, marina.id)).toThrow()
    const bianca = login('bianca@aurora.demo')
    expect(() => db.criar('usuarios', bianca, { empresaId: null, nome: 'X', email: 'x@aurora.demo', senhaHash: hashSenha('abc123'), cargo: 'vendedor', telefone: '', metaMensal: 0, comissao: 0, ativo: true })).toThrow()
  })
})
