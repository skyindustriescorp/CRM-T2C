import { useSyncExternalStore } from 'react'
import type { Empresa, NomeTabela, Sessao, Tabelas, Usuario } from './types'
import { cargoEfetivo, pode, type Acao } from './perm'
import { gerarSeed } from './seed'
import { hashSenha } from './hash'
import { garantirEmpresaNova } from './empresaNova'
import type { Lote } from './io/importar'
import { erroSlug, slugLivre } from './endereco'
import { REMOTO, baixarTudo, empresaPublicaAtual, enviar } from './remoto'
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

function vazio(): Banco {
  return { empresas: [], usuarios: [], contatos: [], funis: [], negocios: [], produtos: [], movimentos: [], vendas: [], conversas: [], tarefas: [], auditoria: [], configs: [] }
}

function carregar(): Banco {
  if (REMOTO) return vazio() // com banco de verdade, os dados chegam depois do login (db.recarregar)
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
  if (REMOTO) return true // o banco de verdade guarda; aqui fica só a cópia em memória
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
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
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

function auditar(s: Sessao, acao: 'criou' | 'editou' | 'apagou' | 'entrou' | 'exportou' | 'importou' | 'restaurou', entidade: string, entidadeId: string | null, resumo: string, noServidor = true) {
  const linha = {
    id: novoId(),
    empresaId: s.empresaId,
    usuarioId: s.usuarioId,
    acao,
    entidade,
    entidadeId,
    resumo,
    criadoEm: new Date().toISOString(),
  }
  banco.auditoria.unshift(linha)
  if (banco.auditoria.length > 3000) banco.auditoria.length = 3000
  // quando o servidor já registra sozinho (cadastro de pessoas, suporte), não manda de novo
  if (noServidor) enviar({ tipo: 'inserir', tabela: 'auditoria', linhas: [{ ...linha, criadoEm: undefined }] })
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
    if (tabela === 'usuarios' && REMOTO) throw new ErroPermissao('Use db.criarUsuario.')
    ;(banco[tabela] as unknown[]).unshift(row)
    enviar({ tipo: 'inserir', tabela, linhas: [row] })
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
    if (tabela === 'usuarios' && REMOTO) {
      delete limpo.senhaHash // senha: db.trocarSenha
      if (limpo.email !== undefined && limpo.email !== lista[i].email) enviar({ tipo: 'funcao', corpo: { acao: 'email', id, email: limpo.email } })
      delete limpo.email
    }
    enviar({ tipo: 'atualizar', tabela, id, patch: limpo })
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
    if (tabela === 'usuarios') enviar({ tipo: 'funcao', corpo: { acao: 'apagar', id } })
    else enviar({ tipo: 'apagar', tabela, ids: [id] })
    auditar(s, 'apagou', tabela, id, rotulo(row), tabela !== 'usuarios')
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
    if (REMOTO) {
      const p = empresaPublicaAtual()
      return p && p.slug === slug.toLowerCase() ? p : null
    }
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
    enviar({ tipo: 'funcao', corpo: { acao: 'apagarEmpresa', empresaId: id, nome: e.nome } })
    auditar(s, 'apagou', 'empresas', id, e.nome, false)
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
    const itens: { produtoId: string; delta: number; movimentoId: string }[] = []
    mudancas.forEach((delta, produtoId) => {
      if (!delta) return
      const p = banco.produtos.find((x) => x.id === produtoId && x.empresaId === s.empresaId)
      if (!p || p.tipo !== 'produto') return
      p.estoque = p.estoque + delta
      const movimentoId = novoId()
      itens.push({ produtoId, delta, movimentoId })
      banco.movimentos.unshift({ id: movimentoId, empresaId: p.empresaId, produtoId, tipo: delta < 0 ? 'saida' : 'entrada', quantidade: Math.abs(delta), motivo, usuarioId: s.usuarioId, criadoEm: new Date().toISOString() })
    })
    if (itens.length) enviar({ tipo: 'rpc', nome: 'ajustar_estoque', args: { p_itens: itens, p_motivo: motivo } })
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
      auditar(s, 'importou', 'importacao', null, resumo, false)
      if (!salvarBanco(banco)) throw new ErroPermissao('Não coube na memória deste navegador. Nesta versão de demonstração, importe um arquivo menor.')
    } catch (e) {
      banco = antes
      salvarBanco(banco)
      throw e
    }
    if (REMOTO) {
      // mesma ordem do banco: primeiro contatos e produtos, depois o que aponta para eles
      for (const t of T) if (lote.criar[t].length) enviar({ tipo: 'inserir', tabela: t, linhas: lote.criar[t].map((r) => ({ ...r, empresaId })) })
      for (const t of ['contatos', 'produtos'] as const) for (const p of lote.editar[t]) if (editados.has(p.id)) enviar({ tipo: 'atualizar', tabela: t, id: p.id, patch: { ...p, id: undefined, empresaId: undefined } })
      const cfg = banco.configs.find((c) => c.empresaId === empresaId)
      if (cfg && Object.keys(lote.config).length) enviar({ tipo: 'atualizar', tabela: 'configs', id: cfg.id, patch: { ...lote.config } })
      enviar({ tipo: 'inserir', tabela: 'auditoria', linhas: [{ ...banco.auditoria[0], criadoEm: undefined }] })
    }
    mudou()
    return () => {
      for (const t of T) {
        checar(s, 'apagar', t)
        ;(banco as unknown as Record<string, unknown[]>)[t] = (banco[t] as { id: string }[]).filter((r) => !criados.has(r.id)).map((r) => editados.get(r.id) ?? r)
      }
      if (REMOTO) {
        for (const t of [...T].reverse()) {
          const ids = lote.criar[t].map((r) => r.id)
          if (ids.length) enviar({ tipo: 'apagar', tabela: t, ids })
        }
        editados.forEach((velho, id) => enviar({ tipo: 'atualizar', tabela: lote.editar.contatos.some((p) => p.id === id) ? 'contatos' : 'produtos', id, patch: { ...velho, id: undefined, empresaId: undefined, criadoEm: undefined } }))
      }
      auditar(s, 'importou', 'importacao', null, `Desfez: ${resumo}`)
      mudou()
    }
  },

  /** Cadastra uma pessoa com login. Com banco de verdade, quem cria o acesso é a função do servidor. */
  criarUsuario(s: Sessao, dados: Omit<Usuario, 'id' | 'criadoEm' | 'senhaHash'>, senha: string): Usuario {
    if (senha.length < 6) throw new ErroPermissao('Senha com no mínimo 6 caracteres.')
    if (!REMOTO) return this.criar('usuarios', s, { ...dados, senhaHash: hashSenha(senha) })
    const row = { ...dados, senhaHash: '', id: novoId(), criadoEm: new Date().toISOString() } as unknown as Record<string, unknown>
    if (s.empresaId) row.empresaId = s.empresaId
    checar(s, 'criar', 'usuarios', row)
    validar('usuarios', row, null)
    banco.usuarios.unshift(row as unknown as Usuario)
    enviar({ tipo: 'funcao', corpo: { acao: 'criar', ...row, senhaHash: undefined, senha } })
    auditar(s, 'criou', 'usuarios', row.id as string, rotulo(row), false)
    mudou()
    return row as unknown as Usuario
  },

  /** Troca a senha de alguém (ou a própria). */
  trocarSenha(s: Sessao, id: string, senha: string) {
    if (senha.length < 6) throw new ErroPermissao('Senha com no mínimo 6 caracteres.')
    if (!REMOTO) return void this.editar('usuarios', s, id, { senhaHash: hashSenha(senha) })
    const alvo = banco.usuarios.find((u) => u.id === id && visivel('usuarios', s, u))
    if (!alvo) throw new ErroPermissao('Pessoa não encontrada.')
    if (id !== s.usuarioId) checar(s, 'editar', 'usuarios', alvo as unknown as Record<string, unknown>)
    enviar({ tipo: 'funcao', corpo: { acao: 'senha', id, senha } })
  },

  /** Com banco de verdade: baixa tudo de novo (depois de entrar ou se algo deu errado). */
  async recarregar() {
    if (!REMOTO) return
    banco = await baixarTudo()
    mudou()
  },

  /** Esvazia a cópia em memória (ao sair). */
  limpar() {
    if (!REMOTO) return
    banco = vazio()
    mudou()
  },

  usuario(id: string) {
    return banco.usuarios.find((u) => u.id === id)
  },

  restaurarExemplo() {
    if (REMOTO) return
    banco = gerarSeed()
    garantirEmpresaNova(banco)
    mudou()
  },
}

