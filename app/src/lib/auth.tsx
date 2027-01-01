import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { db, useVersao } from './db'
import { irPara } from './endereco'
import { REMOTO, sb } from './remoto'
import { cargoEfetivo, pode as podeRegra, type Acao } from './perm'
import type { Cargo, Empresa, NomeTabela, Sessao, Tabelas, Usuario } from './types'

const CHAVE = 'crm-t2c:sessao'

interface Ctx {
  sessao: Sessao | null
  usuario: Usuario | null
  empresa: Empresa | null
  cargo: Cargo | null
  /** Com empresaId, só aceita quem é daquela empresa (ou a equipe T2C, que entra em modo suporte). */
  entrar(email: string, senha: string, empresaId?: string | null): Promise<string | null>
  sair(): void
  abrirEmpresa(id: string | null): void
  pode(acao: Acao, tabela: NomeTabela, row?: object): boolean
}

const AuthCtx = createContext<Ctx | null>(null)

function lerSessao(): Sessao | null {
  try {
    const s = JSON.parse(localStorage.getItem(CHAVE) || 'null') as Sessao | null
    if (s && db.usuario(s.usuarioId)?.ativo) return s
  } catch {
    /* ignora */
  }
  return null
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Sessao | null>(lerSessao)
  useVersao()

  const gravar = (s: Sessao | null) => {
    if (s) localStorage.setItem(CHAVE, JSON.stringify(s))
    else localStorage.removeItem(CHAVE)
    setSessao(s)
  }

  const usuario = sessao ? (db.usuario(sessao.usuarioId) ?? null) : null
  const ativo = usuario?.ativo ? sessao : null
  const empresa = ativo?.empresaId ? (db.obter('empresas', ativo, ativo.empresaId) ?? null) : null

  const entrar = useCallback(async (email: string, senha: string, empresaId?: string | null) => {
    const errado = 'E-mail ou senha incorretos.'
    if (REMOTO) return entrarNoBanco(email, senha, empresaId ?? null, gravar)
    const u = db.autenticar(email, senha)
    if (!u) return errado
    if (empresaId && u.cargo === 'admin') {
      const s: Sessao = { usuarioId: u.id, empresaId, suporte: true }
      gravar(s)
      db.registrar(s, 'entrou', 'suporte', 'Equipe T2C abriu a empresa em modo suporte')
      return null
    }
    // mesma mensagem para não revelar que o e-mail existe em outra empresa
    if (empresaId && u.empresaId !== empresaId) return errado
    const s: Sessao = { usuarioId: u.id, empresaId: u.empresaId }
    gravar(s)
    db.registrar(s, 'entrou', 'sessao', `${u.nome} entrou`)
    return null
  }, [])

  const value = useMemo<Ctx>(
    () => ({
      sessao: ativo,
      usuario: ativo ? usuario : null,
      empresa,
      cargo: ativo && usuario ? cargoEfetivo(usuario, ativo) : null,
      entrar,
      sair: () => {
        gravar(null)
        if (REMOTO) void sb!.auth.signOut().then(() => db.limpar())
      },
      abrirEmpresa: (id) => {
        if (!ativo || usuario?.cargo !== 'admin') return
        const s = { usuarioId: ativo.usuarioId, empresaId: id, suporte: !!id }
        const slugRemoto = id ? db.listar('empresas', ativo).find((e) => e.id === id)?.slug : null
        if (REMOTO) {
          // o banco guarda qual empresa está aberta e registra no histórico dela
          void sb!.rpc('abrir_suporte', { p_empresa: id }).then(({ error }) => {
            if (error) return alert('Não deu para abrir a empresa: ' + error.message)
            localStorage.setItem(CHAVE, JSON.stringify(s))
            irPara(slugRemoto ?? null)
          })
          return
        }
        gravar(s)
        if (id) db.registrar(s, 'entrou', 'suporte', 'Equipe T2C abriu a empresa em modo suporte')
        const slug = id ? db.listar('empresas', s).find((e) => e.id === id)?.slug : null
        irPara(slug ?? null)
      },
      pode: (acao, tabela, row) => (ativo && usuario ? podeRegra(usuario, ativo, acao, tabela, row as Record<string, unknown>) : false),
    }),
    [ativo, usuario, empresa, entrar],
  )
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

/** Login com o banco de verdade. Baixa os dados de quem entrou e confere se é desta empresa. */
async function entrarNoBanco(email: string, senha: string, empresaId: string | null, gravar: (s: Sessao | null) => void): Promise<string | null> {
  const errado = 'E-mail ou senha incorretos.'
  const { data, error } = await sb!.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha })
  if (error || !data.user) return /fetch|network/i.test(error?.message ?? '') ? 'Sem conexão com o servidor. Confira a internet.' : errado
  const falha = async (m: string) => {
    await sb!.auth.signOut()
    db.limpar()
    return m
  }
  try {
    await db.recarregar()
    const u = db.usuario(data.user.id)
    if (!u || !u.ativo) return falha(errado)
    if (u.cargo === 'admin') {
      await sb!.rpc('abrir_suporte', { p_empresa: empresaId })
      if (empresaId) await db.recarregar()
      gravar({ usuarioId: u.id, empresaId, suporte: !!empresaId })
      return null
    }
    if (empresaId && u.empresaId !== empresaId) return falha(errado)
    const s: Sessao = { usuarioId: u.id, empresaId: u.empresaId }
    if (!db.listar('empresas', s).some((e) => e.id === u.empresaId)) return falha('O acesso da sua empresa está suspenso. Fale com a equipe T2C.')
    gravar(s)
    db.registrar(s, 'entrou', 'sessao', `${u.nome} entrou`)
    return null
  } catch (e) {
    return falha(e instanceof Error ? e.message : 'Não deu para carregar os dados.')
  }
}

export function useAuth() {
  const c = useContext(AuthCtx)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}

/** Lista uma tabela já filtrada pela empresa aberta. Re-renderiza quando os dados mudam. */
export function useTabela<K extends NomeTabela>(tabela: K): Tabelas[K][] {
  const v = useVersao()
  const { sessao } = useAuth()
  return useMemo(() => {
    if (!sessao) return []
    try {
      return db.listar(tabela, sessao)
    } catch {
      return []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabela, sessao, v])
}
