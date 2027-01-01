import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { db, useVersao } from './db'
import { irPara } from './endereco'
import { cargoEfetivo, pode as podeRegra, type Acao } from './perm'
import type { Cargo, Empresa, NomeTabela, Sessao, Tabelas, Usuario } from './types'

const CHAVE = 'crm-t2c:sessao'

interface Ctx {
  sessao: Sessao | null
  usuario: Usuario | null
  empresa: Empresa | null
  cargo: Cargo | null
  /** Com empresaId, só aceita quem é daquela empresa (ou a equipe T2C, que entra em modo suporte). */
  entrar(email: string, senha: string, empresaId?: string | null): string | null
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

  const entrar = useCallback((email: string, senha: string, empresaId?: string | null) => {
    const u = db.autenticar(email, senha)
    const errado = 'E-mail ou senha incorretos.'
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
      sair: () => gravar(null),
      abrirEmpresa: (id) => {
        if (!ativo || usuario?.cargo !== 'admin') return
        const s = { usuarioId: ativo.usuarioId, empresaId: id, suporte: !!id }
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
