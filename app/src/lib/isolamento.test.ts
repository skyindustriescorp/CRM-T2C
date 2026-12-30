// Testes de vazamento entre empresas e de permissões por cargo.
// Rodar: npm test. Se qualquer teste falhar, não publique.
import { beforeAll, describe, expect, it } from 'vitest'

// localStorage em memória para rodar fora do navegador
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
  const { db, ErroPermissao } = await import('./db')
  const login = (email: string) => {
    const u = db.autenticar(email, 'demo123')
    if (!u) throw new Error('login falhou: ' + email)
    return { usuarioId: u.id, empresaId: u.empresaId }
  }
  return { db, ErroPermissao, login }
}

describe('isolamento entre empresas', () => {
  it('cada empresa só lê os próprios registros', async () => {
    const { db, login } = await setup()
    const aurora = login('marina@aurora.demo')
    const vertice = login('carlos@vertice.demo')
    for (const t of ['contatos', 'negocios', 'vendas', 'produtos', 'conversas', 'tarefas', 'funis', 'configs', 'movimentos'] as const) {
      const a = db.listar(t, aurora)
      const v = db.listar(t, vertice)
      expect(a.length).toBeGreaterThan(0)
      expect(a.every((r) => (r as { empresaId: string }).empresaId === aurora.empresaId)).toBe(true)
      expect(v.every((r) => (r as { empresaId: string }).empresaId === vertice.empresaId)).toBe(true)
    }
    expect(db.listar('usuarios', aurora).every((u) => u.empresaId === aurora.empresaId)).toBe(true)
    expect(db.listar('empresas', aurora).map((e) => e.id)).toEqual([aurora.empresaId])
  })

  it('não dá para ler, editar ou apagar registro de outra empresa pelo id', async () => {
    const { db, login } = await setup()
    const aurora = login('marina@aurora.demo')
    const vertice = login('carlos@vertice.demo')
    const alvo = db.listar('contatos', vertice)[0]
    expect(db.obter('contatos', aurora, alvo.id)).toBeUndefined()
    expect(() => db.editar('contatos', aurora, alvo.id, { nome: 'invadido' })).toThrow()
    expect(() => db.apagar('contatos', aurora, alvo.id)).toThrow()
    expect(db.obter('contatos', vertice, alvo.id)?.nome).not.toBe('invadido')
  })

  it('criar sempre grava na empresa da sessão, mesmo pedindo outra', async () => {
    const { db, login } = await setup()
    const aurora = login('marina@aurora.demo')
    const vertice = login('carlos@vertice.demo')
    const c = db.criar('contatos', aurora, { empresaId: vertice.empresaId!, nome: 'Teste', telefone: '1', email: '', cidade: '', origem: '', status: 'lead', tags: [], responsavelId: null, interesse: '', resumoIA: '', observacoes: '', ultimoContato: '' })
    expect(c.empresaId).toBe(aurora.empresaId)
    expect(db.obter('contatos', vertice, c.id)).toBeUndefined()
  })

  it('não dá para mover registro para outra empresa editando empresaId', async () => {
    const { db, login } = await setup()
    const aurora = login('marina@aurora.demo')
    const vertice = login('carlos@vertice.demo')
    const p = db.listar('produtos', aurora)[0]
    db.editar('produtos', aurora, p.id, { empresaId: vertice.empresaId! } as never)
    expect(db.obter('produtos', aurora, p.id)?.empresaId).toBe(aurora.empresaId)
  })
})

describe('permissões por cargo', () => {
  it('vendedor não apaga nada e não mexe em produtos', async () => {
    const { db, login, ErroPermissao } = await setup()
    const bianca = login('bianca@aurora.demo')
    const c = db.listar('contatos', bianca)[0]
    expect(() => db.apagar('contatos', bianca, c.id)).toThrow(ErroPermissao)
    const p = db.listar('produtos', bianca)[0]
    expect(() => db.editar('produtos', bianca, p.id, { preco: 1 })).toThrow(ErroPermissao)
  })

  it('vendedor só edita o que é dele', async () => {
    const { db, login, ErroPermissao } = await setup()
    const bianca = login('bianca@aurora.demo')
    const contatos = db.listar('contatos', bianca)
    const meu = contatos.find((c) => c.responsavelId === bianca.usuarioId)!
    const outro = contatos.find((c) => c.responsavelId && c.responsavelId !== bianca.usuarioId)!
    expect(() => db.editar('contatos', bianca, meu.id, { observacoes: 'ok' })).not.toThrow()
    expect(() => db.editar('contatos', bianca, outro.id, { observacoes: 'x' })).toThrow(ErroPermissao)
  })

  it('vendedor só vê os próprios dados; conversas são de todos', async () => {
    const { db, login, ErroPermissao } = await setup()
    const bianca = login('bianca@aurora.demo')
    const gerente = login('rafael@aurora.demo')
    const eu = bianca.usuarioId
    // o gerente vê vendas de outras pessoas, a vendedora não
    expect(db.listar('vendas', gerente).some((v) => v.vendedorId !== eu)).toBe(true)
    expect(db.listar('vendas', bianca).every((v) => v.vendedorId === eu)).toBe(true)
    expect(db.listar('negocios', bianca).every((n) => n.responsavelId === eu)).toBe(true)
    expect(db.listar('tarefas', bianca).every((t) => t.responsavelId === eu)).toBe(true)
    expect(db.listar('movimentos', bianca)).toHaveLength(0)
    // conversas: todas visíveis, e o contato de cada conversa também
    expect(db.listar('conversas', bianca)).toHaveLength(db.listar('conversas', gerente).length)
    const ids = new Set(db.listar('contatos', bianca).map((c) => c.id))
    expect(db.listar('conversas', bianca).every((c) => ids.has(c.contatoId))).toBe(true)
    // venda de outra pessoa: nem pelo id
    const alheia = db.listar('vendas', gerente).find((v) => v.vendedorId !== eu)!
    expect(db.obter('vendas', bianca, alheia.id)).toBeUndefined()
    // não cria venda em nome de outra pessoa
    const base = { ...alheia, id: undefined, criadoEm: undefined } as never
    expect(() => db.criar('vendas', bianca, base)).toThrow(ErroPermissao)
  })

  it('gerente edita e apaga dados, mas não mexe no dono', async () => {
    const { db, login, ErroPermissao } = await setup()
    const rafael = login('rafael@aurora.demo')
    const t = db.listar('tarefas', rafael)[0]
    expect(() => db.apagar('tarefas', rafael, t.id)).not.toThrow()
    const dono = db.listar('usuarios', rafael).find((u) => u.cargo === 'dono')!
    expect(() => db.editar('usuarios', rafael, dono.id, { nome: 'x' })).toThrow(ErroPermissao)
  })

  it('equipe T2C não vê dados das empresas sem entrar em modo suporte', async () => {
    const { db, login, ErroPermissao } = await setup()
    const admin = login('admin@t2c.demo')
    expect(() => db.listar('contatos', admin)).toThrow(ErroPermissao)
    expect(db.listar('empresas', admin).length).toBe(3) // Aurora, Vértice e a Empresa Nova (do zero)
  })

  it('senha errada não entra', async () => {
    const { db } = await setup()
    expect(db.autenticar('marina@aurora.demo', 'errada')).toBeNull()
  })
})

describe('indicadores', () => {
  it('PA = peças vendidas ÷ atendimentos com venda', async () => {
    const { calcPA, pecasVenda } = await import('./format')
    const v1 = { itens: [{ quantidade: 2 }, { quantidade: 1 }] }
    const v2 = { itens: [{ quantidade: 1 }] }
    expect(pecasVenda(v1)).toBe(3)
    expect(calcPA([v1, v2])).toBe(2)
    expect(calcPA([])).toBe(0)
  })
})
