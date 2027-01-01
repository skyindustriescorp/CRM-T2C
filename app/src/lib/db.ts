import { useSyncExternalStore } from 'react'
import type { Empresa, NomeTabela, Sessao, Tabelas, Usuario } from './types'
import { cargoEfetivo, pode, type Acao } from './perm'
import { gerarSeed } from './seed'
import { hashSenha } from './hash'
import { garantirEmpresaNova } from './empresaNova'
import type { Lote } from './io/importar'
import { erroSlug, slugLivre } from './endereco'
export { hashSenha }

/**
 * Camada de dados LOCAL (navegador). Simula o que o banco real fará:
 * - toda leitura é filtrada pela empresa da sessão (equivalente ao RLS "using");
 * - toda escrita força empresaId = empresa da sessão (equivalente ao "with check");
 * - toda ação passa pela matriz de permissões e vira linha de auditoria.
 * Para ligar no Supabase depois, só esta camada muda; as telas continuam iguais.
 */

const CHAVE = 'crm-t2c:v1'

type Banco = { [K in NomeTabela]: Tabelas[K][] }

export class ErroPermissao extends Error {
  constructor(msg = 'Seu cargo não permite essa ação.') {
    super(msg)
  }
}

let banco: Banco = carregar()
let versao = 0
const ouvintes = new Set<() => void>()

function carregar(): Banco {
  try {
    const bruto = localStorage.getItem(CHAVE)
    if (bruto) {
      const b = JSON.parse(bruto) as Banco
      const faltaSlug = garantirSlugs(b)
      if (garantirEmpresaNova(b) || faltaSlug) salvarBanco(b)
      return b
    }
  } catch {
    /* dados corrompidos: recria */
  }
  const novo = gerarSeed()
  garantirEmpresaNova(novo)
  salvarBanco(novo)
  return novo
}

/** Dados salvos antes de existir o endereço por empresa: cria o apelido a partir do nome. */
function garantirSlugs(b: Banco) {
  let mudou = false
  b.empresas.forEach((e) => {
    if (e.slug) return
    e.slug = slugLivre(e.nome, b.empresas.map((x) => x.slug).filter(Boolean))
    mudou = true
  })
  return mudou
}

/** Regras que o banco real também aplica (restrições únicas e trigger). */
function validar(tabela: NomeTabela, row: Record<string, unknown>, id: string | null) {
  if (tabela === 'empresas') {
    const slug = String(row.slug ?? '')
    const erro = erroSlug(slug, banco.empresas.filter((e) => e.id !== id).map((e) => e.slug))
    if (erro) throw new ErroPermissao(`Endereço da empresa: ${erro}`)
    if (!String(row.nome ?? '').trim()) throw new ErroPermissao('Informe o nome da empresa.')
  }
  if (tabela === 'usuarios') {
    const email = String(row.email ?? '').trim().toLowerCase()
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new ErroPermissao('E-mail inválido.')
    if (banco.usuarios.some((u) => u.id !== id && u.email.toLowerCase() === email)) throw new ErroPermissao('Esse e-mail já tem conta no sistema.')
  }
}

function salvarBanco(b: Banco) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(b))
    return true
  } catch {
    return false // sem espaço ou modo privado: segue só em memória
  }
}

function mudou() {
  versao++
  salvarBanco(banco)
  ouvintes.forEach((f) => f())
}

export function assinar(f: () => void) {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}

export function useVersao() {
  return useSyncExternalStore(assinar, () => versao)
}

export function novoId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

const comEmpresa: NomeTabela[] = ['contatos', 'funis', 'negocios', 'produtos', 'movimentos', 'vendas', 'conversas', 'tarefas', 'configs', 'auditoria']

function usuarioDa(s: Sessao): Usuario {
  const u = banco.usuarios.find((x) => x.id === s.usuarioId && x.ativo)
  if (!u) throw new ErroPermissao('Sessão inválida. Entre de novo.')
  return u
}

/** Filtro de isolamento: o que esta sessão pode enxergar desta tabela. */
/**
 * Vendedor só vê os dados dele. A conversa é a única coisa compartilhada (é o mesmo WhatsApp),
 * então o contato de qualquer conversa também aparece, para dar para atender.
 */
function vendedorVe(tabela: NomeTabela, eu: string, r: Record<string, unknown>, empresaId: string): boolean {
  switch (tabela) {
    case 'vendas':
      return r.vendedorId === eu
    case 'negocios':
    case 'tarefas':
      return r.responsavelId === eu
    case 'movimentos':
      return false
    case 'contatos':
      return r.responsavelId === eu || r.responsavelId == null || banco.conversas.some((c) => c.empresaId === empresaId && c.contatoId === r.id)
    default:
      return true
  }
}

function visivel<K extends NomeTabela>(tabela: K, s: Sessao, row: Tabelas[K]): boolean {
  const u = usuarioDa(s)
  const r = row as unknown as Record<string, unknown>
  if (comEmpresa.includes(tabela)) {
    if (s.empresaId == null || r.empresaId !== s.empresaId) return false
    if (cargoEfetivo(u, s) === 'vendedor') return vendedorVe(tabela, u.id, r, s.empresaId)
    return true
  }
  if (tabela === 'usuarios') {
    if (s.empresaId) return r.empresaId === s.empresaId
    return u.cargo === 'admin'
  }
  if (tabela === 'empresas') {
    if (u.cargo === 'admin') return true
    return r.id === s.empresaId
  }
  return false
}

function checar(s: Sessao, acao: Acao, tabela: NomeTabela, row?: Record<string, unknown>) {
  const u = usuarioDa(s)
  if (!pode(u, s, acao, tabela, row)) throw new ErroPermissao()
  return u
}

function auditar(s: Sessao, acao: 'criou' | 'editou' | 'apagou' | 'entrou' | 'exportou' | 'importou' | 'restaurou', entidade: string, entidadeId: string | null, resumo: string) {
  banco.auditoria.unshift({
    id: novoId(),
    empresaId: s.empresaId,
    usuarioId: s.usuarioId,
    acao,
    entidade,
    entidadeId,
    resumo,
    criadoEm: new Date().toISOString(),
  })
  if (banco.auditoria.length > 3000) banco.auditoria.length = 3000
}

function rotulo(row: Record<string, unknown>): string {
  return String(row.nome ?? row.titulo ?? (row.numero != null ? `#${row.numero}` : row.id))
}

export const db = {
  listar<K extends NomeTabela>(tabela: K, s: Sessao): Tabelas[K][] {
    checar(s, 'ler', tabela)
    return (banco[tabela] as Tabelas[K][]).filter((r) => visivel(tabela, s, r))
  },

  obter<K extends NomeTabela>(tabela: K, s: Sessao, id: string): Tabelas[K] | undefined {
    return this.listar(tabela, s).find((r) => (r as { id: string }).id === id)
  },

  criar<K extends NomeTabela>(tabela: K, s: Sessao, dados: Omit<Tabelas[K], 'id' | 'criadoEm'> & Partial<Pick<Tabelas[K], never>>): Tabelas[K] {
    const row = { ...dados, id: novoId(), criadoEm: new Date().toISOString() } as unknown as Record<string, unknown>
    if (comEmpresa.includes(tabela)) row.empresaId = s.empresaId // "with check": nunca grava em outra empresa
    if (tabela === 'usuarios' && s.empresaId) row.empresaId = s.empresaId
    checar(s, 'criar', tabela, row)
    validar(tabela, row, null)
    ;(banco[tabela] as unknown[]).unshift(row)
    auditar(s, 'criou', tabela, row.id as string, rotulo(row))
    mudou()
    return row as unknown as Tabelas[K]
  },

  editar<K extends NomeTabela>(tabela: K, s: Sessao, id: string, patch: Partial<Tabelas[K]>, opts: { silencioso?: boolean } = {}): Tabelas[K] {
    const lista = banco[tabela] as unknown as Record<string, unknown>[]
    const i = lista.findIndex((r) => r.id === id && visivel(tabela, s, r as unknown as Tabelas[K]))
    if (i < 0) throw new ErroPermissao('Registro não encontrado nesta empresa.')
    checar(s, 'editar', tabela, lista[i])
    const limpo = { ...(patch as Record<string, unknown>) }
    delete limpo.id
    delete limpo.empresaId // não dá para mover registro para outra empresa
    delete limpo.criadoEm
    if (tabela === 'empresas' && usuarioDa(s).cargo !== 'admin') {
      // plano, suspensão e endereço só a T2C muda
      delete limpo.plano
      delete limpo.ativo
      delete limpo.slug
    }
    if (tabela === 'usuarios' && usuarioDa(s).cargo !== 'admin') delete limpo.empresaId
    validar(tabela, { ...lista[i], ...limpo }, id)
    lista[i] = { ...lista[i], ...limpo }
    if (!opts.silencioso) auditar(s, 'editou', tabela, id, rotulo(lista[i]))
    mudou()
    return lista[i] as unknown as Tabelas[K]
  },

  apagar(tabela: NomeTabela, s: Sessao, id: string) {
    const lista = banco[tabela] as unknown as Record<string, unknown>[]
    const i = lista.findIndex((r) => r.id === id && visivel(tabela, s, r as never))
    if (i < 0) throw new ErroPermissao('Registro não encontrado nesta empresa.')
    checar(s, 'apagar', tabela, lista[i])
    const [row] = lista.splice(i, 1)
    auditar(s, 'apagou', tabela, id, rotulo(row))
    mudou()
  },

  registrar(s: Sessao, acao: 'entrou' | 'exportou', entidade: string, resumo: string) {
    auditar(s, acao, entidade, null, resumo)
    mudou()
  },

  /**
   * O que a página de login de uma empresa pode saber antes de alguém entrar: só nome e se está ativa.
   * No banco real é uma função pública que devolve apenas esses campos.
   */
  empresaPublica(slug: string): Pick<Empresa, 'id' | 'nome' | 'slug' | 'ativo'> | null {
    const e = banco.empresas.find((x) => x.slug === slug.toLowerCase())
    return e ? { id: e.id, nome: e.nome, slug: e.slug, ativo: e.ativo } : null
  },

  /**
   * Apaga a empresa e TUDO dela (equipe, clientes, vendas, conversas...). Só a equipe T2C.
   * No banco real: "on delete cascade" nas tabelas da empresa e remoção das contas de acesso.
   */
  apagarEmpresa(s: Sessao, id: string) {
    const u = usuarioDa(s)
    if (u.cargo !== 'admin' || s.empresaId) throw new ErroPermissao()
    const e = banco.empresas.find((x) => x.id === id)
    if (!e) throw new ErroPermissao('Empresa não encontrada.')
    const tabelas = banco as unknown as Record<string, { empresaId: string | null }[]>
    for (const t of comEmpresa) tabelas[t] = tabelas[t].filter((r) => r.empresaId !== id)
    banco.usuarios = banco.usuarios.filter((x) => x.empresaId !== id)
    banco.empresas = banco.empresas.filter((x) => x.id !== id)
    auditar(s, 'apagou', 'empresas', id, e.nome)
    mudou()
  },

  /** Login local. Devolve o usuário se e-mail e senha batem. */
  autenticar(email: string, senha: string): Usuario | null {
    const h = hashSenha(senha)
    const u = banco.usuarios.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
    if (!u || u.senhaHash !== h || !u.ativo) return null
    if (u.empresaId) {
      const e = banco.empresas.find((x) => x.id === u.empresaId)
      if (!e || !e.ativo) return null
    }
    return u
  },

  /**
   * Baixa/devolução de estoque por causa de uma venda. Roda como regra do sistema (no banco real é um trigger),
   * por isso o vendedor consegue vender sem ter permissão de editar produtos. Continua preso à empresa da sessão.
   */
  ajustarEstoquePorVenda(s: Sessao, mudancas: Map<string, number>, motivo: string) {
    usuarioDa(s)
    mudancas.forEach((delta, produtoId) => {
      if (!delta) return
      const p = banco.produtos.find((x) => x.id === produtoId && x.empresaId === s.empresaId)
      if (!p || p.tipo !== 'produto') return
      p.estoque = p.estoque + delta
      banco.movimentos.unshift({ id: novoId(), empresaId: p.empresaId, produtoId, tipo: delta < 0 ? 'saida' : 'entrada', quantidade: Math.abs(delta), motivo, usuarioId: s.usuarioId, criadoEm: new Date().toISOString() })
    })
    mudou()
  },

  /**
   * Grava uma importação inteira de uma vez, ou nada. Cada linha passa pela mesma permissão de um cadastro feito à mão.
   * Devolve a função que desfaz. No banco real isto é uma função única no servidor, dentro de uma transação.
   */
  importar(s: Sessao, lote: Lote, resumo: string): () => void {
    const empresaId = s.empresaId
    if (!empresaId) throw new ErroPermissao()
    checar(s, 'editar', 'configs', banco.configs.find((c) => c.empresaId === empresaId) as unknown as Record<string, unknown>) // só dono e gerente importam
    const antes = { ...banco, auditoria: [...banco.auditoria] }
    const T = ['contatos', 'produtos', 'vendas', 'negocios'] as const
    const criados = new Set<string>()
    const editados = new Map<string, Record<string, unknown>>()
    try {
      for (const t of T) {
        const novos = lote.criar[t].map((r) => ({ ...r, empresaId }))
        novos.forEach((r) => {
          checar(s, 'criar', t, r as unknown as Record<string, unknown>)
          criados.add(r.id)
        })
        ;(banco as unknown as Record<string, unknown[]>)[t] = [...novos, ...banco[t]]
      }
      for (const t of ['contatos', 'produtos'] as const) {
        const patches = new Map(lote.editar[t].map((p) => [p.id, p]))
        ;(banco as unknown as Record<string, unknown[]>)[t] = banco[t].map((r) => {
          const p = patches.get(r.id)
          if (!p || r.empresaId !== empresaId) return r
          checar(s, 'editar', t, r as unknown as Record<string, unknown>)
          editados.set(r.id, r as unknown as Record<string, unknown>)
          return { ...r, ...p, id: r.id, empresaId }
        })
      }
      if (Object.keys(lote.config).length)
        banco.configs = banco.configs.map((c) => {
          if (c.empresaId !== empresaId) return c
          checar(s, 'editar', 'configs', c as unknown as Record<string, unknown>)
          return { ...c, ...lote.config }
        })
      auditar(s, 'importou', 'importacao', null, resumo)
      if (!salvarBanco(banco)) throw new ErroPermissao('Não coube na memória deste navegador. Nesta versão de demonstração, importe um arquivo menor.')
    } catch (e) {
      banco = antes
      salvarBanco(banco)
      throw e
    }
    mudou()
    return () => {
      for (const t of T) {
        checar(s, 'apagar', t)
        ;(banco as unknown as Record<string, unknown[]>)[t] = (banco[t] as { id: string }[]).filter((r) => !criados.has(r.id)).map((r) => editados.get(r.id) ?? r)
      }
      auditar(s, 'importou', 'importacao', null, `Desfez: ${resumo}`)
      mudou()
    }
  },

  usuario(id: string) {
    return banco.usuarios.find((u) => u.id === id)
  },

  restaurarExemplo() {
    banco = gerarSeed()
    garantirEmpresaNova(banco)
    mudou()
  },
}

