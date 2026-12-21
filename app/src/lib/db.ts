import { useSyncExternalStore } from 'react'
import type { NomeTabela, Sessao, Tabelas, Usuario } from './types'
import { cargoEfetivo, pode, type Acao } from './perm'
import { gerarSeed } from './seed'
import { hashSenha } from './hash'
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
    if (bruto) return JSON.parse(bruto) as Banco
  } catch {
    /* dados corrompidos: recria */
  }
  const novo = gerarSeed()
  salvarBanco(novo)
  return novo
}

function salvarBanco(b: Banco) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(b))
  } catch {
    /* sem espaço ou modo privado: segue só em memória */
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

function auditar(s: Sessao, acao: 'criou' | 'editou' | 'apagou' | 'entrou' | 'exportou' | 'restaurou', entidade: string, entidadeId: string | null, resumo: string) {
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

  usuario(id: string) {
    return banco.usuarios.find((u) => u.id === id)
  },

  restaurarExemplo() {
    banco = gerarSeed()
    mudou()
  },
}

