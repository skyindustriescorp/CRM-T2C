import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Empresa, NomeTabela, Tabelas } from './types'

/**
 * Ligação com o banco de verdade (Supabase). Só liga se o endereço e a chave pública
 * forem informados na hora de gerar o sistema (VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY).
 * Sem eles, o CRM roda como demonstração, com os dados no navegador.
 *
 * Como funciona: ao entrar, baixa tudo o que a pessoa pode ver (o banco já filtra por empresa e cargo).
 * As telas leem essa cópia na hora. Cada mudança vai para uma fila que grava no banco, em ordem.
 * Se o banco recusar alguma coisa, avisa e baixa tudo de novo, para a tela voltar a mostrar o que vale.
 */

const URL_SB = import.meta.env.VITE_SUPABASE_URL as string | undefined
// chave pública: a nova (sb_publishable_...) ou a antiga (anon)
const CHAVE_SB = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined
export const REMOTO = !!(URL_SB && CHAVE_SB)
export const sb: SupabaseClient | null = REMOTO ? createClient(URL_SB!, CHAVE_SB!, { auth: { storageKey: 'crm-t2c:login' } }) : null

export type Banco = { [K in NomeTabela]: Tabelas[K][] }
export const TABELAS: NomeTabela[] = ['empresas', 'usuarios', 'configs', 'contatos', 'funis', 'negocios', 'produtos', 'movimentos', 'vendas', 'conversas', 'tarefas', 'auditoria']

// ---------- nomes das colunas ----------
const ESPECIAIS: Record<string, string> = { resumoIA: 'resumo_ia' }
const ESPECIAIS_VOLTA = Object.fromEntries(Object.entries(ESPECIAIS).map(([a, b]) => [b, a]))
const paraColuna = (k: string) => ESPECIAIS[k] ?? k.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase())
const paraCampo = (k: string) => ESPECIAIS_VOLTA[k] ?? k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())
const DATAS = new Set(['previsao', 'data', 'vence'])
const SO_NO_APP = new Set(['senhaHash']) // senha nunca vai para a tabela: fica no login do Supabase

/** Linha do aplicativo -> linha do banco. */
export function paraBanco(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    if (SO_NO_APP.has(k) || v === undefined) continue
    let val = v
    if (val === '' && (DATAS.has(k) || (k.endsWith('Id') && k !== 'etapaId'))) val = null
    out[paraColuna(k)] = val
  }
  return out
}

/** Linha do banco -> linha do aplicativo. */
export function doBanco(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    const campo = paraCampo(k)
    let val = v
    if (typeof val === 'string' && (campo.endsWith('Em') || campo === 'ultimoContato')) val = new Date(val).toISOString()
    if (val === null && DATAS.has(campo)) val = ''
    out[campo] = val
  }
  return out
}

// ---------- leitura ----------
async function lerTabela(t: NomeTabela) {
  const linhas: Record<string, unknown>[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb!.from(t).select('*').range(de, de + 999)
    if (error) throw new Error(`Não deu para ler ${t}: ${error.message}`)
    linhas.push(...(data ?? []).map(doBanco))
    if (!data || data.length < 1000) break
  }
  return linhas
}

/** Baixa tudo o que esta pessoa pode ver. */
export async function baixarTudo(): Promise<Banco> {
  const partes = await Promise.all(TABELAS.map(lerTabela))
  const b = Object.fromEntries(TABELAS.map((t, i) => [t, partes[i]])) as unknown as Banco
  b.usuarios.forEach((u) => (u.senhaHash = ''))
  b.auditoria.sort((x, y) => y.criadoEm.localeCompare(x.criadoEm))
  return b
}

let publica: Pick<Empresa, 'id' | 'nome' | 'slug' | 'ativo'> | null = null
/** Nome da empresa do endereço atual, para a página de login (sem precisar estar logado). */
export async function buscarEmpresaPublica(slug: string) {
  const { data } = await sb!.rpc('empresa_publica', { p_slug: slug })
  publica = (data as typeof publica[] | null)?.[0] ?? null
  return publica
}
export const empresaPublicaAtual = () => publica

// ---------- fila de gravação ----------
export type Operacao =
  | { tipo: 'inserir'; tabela: NomeTabela; linhas: Record<string, unknown>[] }
  | { tipo: 'atualizar'; tabela: NomeTabela; id: string; patch: Record<string, unknown> }
  | { tipo: 'apagar'; tabela: NomeTabela; ids: string[] }
  | { tipo: 'rpc'; nome: string; args: Record<string, unknown> }
  | { tipo: 'funcao'; corpo: Record<string, unknown> }

const fila: Operacao[] = []
let rodando = false
type Aviso = { pendentes: number; erro?: string }
const ouvintes = new Set<(a: Aviso) => void>()
/** Avisa a tela quando está salvando e quando o banco recusou algo. */
export function ouvirFila(f: (a: Aviso) => void) {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}
export const pendentes = () => fila.length + (rodando ? 1 : 0)
const avisar = (erro?: string) => ouvintes.forEach((f) => f({ pendentes: pendentes(), erro }))

export function enviar(op: Operacao) {
  if (!REMOTO) return
  fila.push(op)
  avisar()
  void rodar()
}

/** Chama a função do servidor que cadastra e remove pessoas. Devolve a mensagem de erro, se houver. */
export async function chamarFuncao(corpo: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await sb!.functions.invoke('usuarios', { body: corpo })
  if (error) {
    const ctx = (error as { context?: Response }).context
    try {
      const j = ctx ? await ctx.json() : null
      if (j?.erro) return j.erro as string
    } catch {
      /* sem corpo */
    }
    return 'Não deu para falar com o servidor. Tente de novo.'
  }
  return (data as { erro?: string } | null)?.erro ?? null
}

async function executar(op: Operacao): Promise<string | null> {
  switch (op.tipo) {
    case 'inserir': {
      for (let i = 0; i < op.linhas.length; i += 500) {
        const { error } = await sb!.from(op.tabela).insert(op.linhas.slice(i, i + 500).map(paraBanco))
        if (error) return error.message
      }
      return null
    }
    case 'atualizar': {
      const patch = paraBanco(op.patch)
      if (!Object.keys(patch).length) return null
      const { error, count } = await sb!.from(op.tabela).update(patch, { count: 'exact' }).eq('id', op.id)
      if (error) return error.message
      return count === 0 ? 'O banco não deixou alterar esse registro.' : null
    }
    case 'apagar': {
      const { error } = await sb!.from(op.tabela).delete().in('id', op.ids)
      return error?.message ?? null
    }
    case 'rpc': {
      const { error } = await sb!.rpc(op.nome, op.args)
      return error?.message ?? null
    }
    case 'funcao':
      return chamarFuncao(op.corpo)
  }
}

async function rodar() {
  if (rodando) return
  rodando = true
  try {
    while (fila.length) {
      const op = fila[0]
      let msg: string | null
      try {
        msg = await executar(op)
      } catch (e) {
        msg = e instanceof Error ? e.message : String(e)
      }
      fila.shift()
      if (msg) {
        fila.length = 0 // o resto dependia deste passo: descarta e recarrega
        rodando = false
        avisar(msg)
        return
      }
      avisar()
    }
  } finally {
    rodando = false
    avisar()
  }
}

if (REMOTO && typeof window !== 'undefined')
  window.addEventListener('beforeunload', (e) => {
    if (pendentes()) e.preventDefault() // ainda salvando
  })
