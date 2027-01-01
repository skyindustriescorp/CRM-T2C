import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, Outlet, useNavigate } from 'react-router-dom'
import { ChartColumn, Ellipsis, Funnel, LayoutDashboard, ListChecks, LogOut, MessageCircle, Package, Settings, ShieldCheck, ShoppingBag, Target, UserRound, Users, X } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { nomeCargo } from '../lib/perm'
import { Avatar, BotaoTema, cx } from './ui'
import { hoje } from '../lib/format'
import { Lente, Vidro } from './vidro'
import { useLuzNaBorda, usePresenca } from './movimento'
import { Cenario } from './Cenario'

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 535 400" className={className} aria-hidden>
      <path fill="#F01153" d="M0 0H250V92H200L70 400H22L90 92H0Z" />
      <path fill="#FEA502" d="M285 0H535V92H485L355 400H307L375 92H285Z" />
    </svg>
  )
}

const MENU = [
  { to: '/', t: 'Painel', I: LayoutDashboard },
  { to: '/conversas', t: 'Conversas', I: MessageCircle },
  { to: '/contatos', t: 'Contatos', I: Users },
  { to: '/funil', t: 'Funil', I: Funnel },
  { to: '/vendas', t: 'Vendas', I: ShoppingBag },
  { to: '/produtos', t: 'Produtos', I: Package },
  { to: '/tarefas', t: 'Tarefas', I: ListChecks },
  { to: '/equipe', t: 'Equipe', I: Target },
  { to: '/relatorios', t: 'Relatórios', I: ChartColumn },
  { to: '/ajustes', t: 'Ajustes', I: Settings },
]
/** Atalhos fixos da barra de baixo no celular. O resto fica em "Mais". */
const NA_BARRA = ['/', '/conversas', '/funil', '/vendas']
export const ordemMenu = (to: string) => MENU.findIndex((m) => m.to === to)

function Selo({ n, className }: { n?: number; className?: string }) {
  if (!n) return null
  return <span key={n} className={cx('bolha relative z-[2] tnum min-w-5 h-5 px-1.5 rounded-full bg-perigo text-white text-[11px] font-semibold grid place-items-center', className)}>{n}</span>
}

function MenuUsuario() {
  const { usuario, cargo, sair } = useAuth()
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const { montado, saindo } = usePresenca(aberto, 200)
  useEffect(() => {
    const f = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setAberto(false)
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [])
  if (!usuario || !cargo) return null
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-haspopup="menu" className="flex items-center gap-2.5 botao rounded-full pl-1 pr-1 sm:pr-3 h-10 hover:bg-suave/60">
        <Avatar nome={usuario.nome} />
        <span className="hidden sm:flex flex-col items-start leading-tight">
          <span className="text-[13px] font-medium">{usuario.nome.split(' ')[0]}</span>
          <span className="text-[11px] text-fraco">{nomeCargo[cargo]}</span>
        </span>
      </button>
      {montado && (
        <Vidro role="menu" inert={saindo} className={cx('vidro-cheio absolute right-0 top-14 z-40 w-60 rounded-cx p-1.5 anima-entra origin-top-right', saindo && 'saindo')}>
          <div className="px-3 py-2">
            <p className="text-sm font-medium truncate">{usuario.nome}</p>
            <p className="text-xs text-fraco truncate">{usuario.email}</p>
          </div>
          {usuario.empresaId && (
            <button role="menuitem" onClick={() => { setAberto(false); nav('/equipe?perfil=1') }} className="flex w-full items-center gap-2 rounded-lg px-3 h-9 text-sm text-fraco hover:text-texto hover:bg-suave">
              <UserRound className="size-4" /> Meu perfil
            </button>
          )}
          <button role="menuitem" onClick={sair} className="flex w-full items-center gap-2 rounded-lg px-3 h-9 text-sm text-fraco hover:text-texto hover:bg-suave">
            <LogOut className="size-4" /> Sair
          </button>
        </Vidro>
      )}
    </div>
  )
}

export function Layout({ destino, pagina, saindo, dir }: { destino: string; pagina: string; saindo: boolean; dir: number }) {
  const { empresa, sessao, abrirEmpresa, usuario, cargo } = useAuth()
  const conversas = useTabela('conversas')
  const tarefas = useTabela('tarefas')
  const [mais, setMais] = useState(false)
  useLuzNaBorda()
  const folha = usePresenca(mais, 200)
  useEffect(() => {
    setMais(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pagina])
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setMais(false)
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  const aguardando = conversas.filter((c) => c.status === 'aguardando').length
  const atrasadas = tarefas.filter((t) => !t.feita && t.vence < hoje() && (usuario?.cargo !== 'vendedor' || t.responsavelId === usuario.id)).length
  const selo: Record<string, number> = { '/conversas': aguardando, '/tarefas': atrasadas }

  const itens = MENU.filter((m) => cargo !== 'vendedor' || m.to !== '/relatorios').map((m) => (cargo === 'vendedor' && m.to === '/equipe' ? { ...m, t: 'Minha meta' } : m))
  const barra = itens.filter((m) => NA_BARRA.includes(m.to))
  const resto = itens.filter((m) => !NA_BARRA.includes(m.to))
  const noResto = resto.some((m) => m.to === destino)
  const seloResto = resto.reduce((s, m) => s + (selo[m.to] ?? 0), 0)
  const alvoBarra = mais || noResto ? 'mais' : destino

  return (
    <div className="relative min-h-dvh flex flex-col">
      <Cenario lugar={destino} calma={destino === '/' ? 1 : 0.25} />
      {sessao?.suporte && (
        <div className="bg-acento text-sobre-acento text-[13px] font-medium">
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 min-h-9 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4 shrink-0" /> Modo suporte da T2C em {empresa?.nome}<span className="hidden md:inline">. Tudo que você fizer fica registrado.</span>
            </span>
            <button className="underline underline-offset-2" onClick={() => abrirEmpresa(null)}>
              Voltar ao painel T2C
            </button>
          </div>
        </div>
      )}
      <header className="topo sticky top-0 z-30 pt-3 px-3 sm:px-6">
        <Vidro className="barra-vidro mx-auto max-w-[1400px] h-14 rounded-full pl-5 pr-2 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-3 shrink-0" aria-label="Início">
            <Logo className="h-5 w-auto" />
            <span className="block leading-tight">
              <span className="block text-[13px] font-semibold">{empresa?.nome ?? 'Sistema CRM T2C'}</span>
              <span className="block text-[11px] text-fraco">Sistema CRM T2C</span>
            </span>
          </Link>
          <nav aria-label="Principal" className="relative hidden xl:flex items-center mx-auto">
            {itens.map((m) => (
              <Link
                key={m.to}
                to={m.to}
                data-ativo={m.to === destino}
                aria-current={m.to === destino ? 'page' : undefined}
                className={cx('inline-flex items-center gap-1.5 h-10 rounded-full px-3 text-[13px] transition-colors whitespace-nowrap', m.to === destino ? 'text-texto font-semibold' : 'text-fraco hover:text-texto')}
              >
                {m.t}
                <Selo n={selo[m.to]} />
              </Link>
            ))}
            <Lente alvo={destino} />
          </nav>
          <div className="ml-auto xl:ml-0 flex items-center gap-1">
            <BotaoTema />
            <MenuUsuario />
          </div>
        </Vidro>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-8 pt-7 pb-32 xl:pb-8 overflow-x-clip">
        <div key={pagina} className={saindo ? 'pagina-sai' : 'pagina'} style={{ '--dir': dir } as CSSProperties}>
          <Outlet />
        </div>
      </main>

      {/* Celular e tablet: barra de vidro embaixo */}
      {folha.montado && (
        <div className={cx('xl:hidden fixed inset-0 z-30', folha.saindo && 'saindo')} inert={folha.saindo}>
          <div className="absolute inset-0 bg-black/25 anima-fundo" onClick={() => setMais(false)} />
          <Vidro className="vidro-cheio anima-entra origin-bottom absolute inset-x-4 bottom-[104px] mx-auto max-w-md rounded-cx p-2 grid grid-cols-2 gap-1">
            {resto.map((m) => (
              <Link key={m.to} to={m.to} onClick={() => setMais(false)} aria-current={m.to === destino ? 'page' : undefined} className={cx('flex items-center gap-3 h-12 rounded-2xl px-3 text-sm', m.to === destino ? 'bg-acento-suave text-acento-texto font-semibold' : 'hover:bg-suave/60')}>
                <m.I className="size-5" /> {m.t}
                <Selo n={selo[m.to]} className="ml-auto" />
              </Link>
            ))}
          </Vidro>
        </div>
      )}
      <div className="xl:hidden fixed z-40 inset-x-0 bottom-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pointer-events-none">
        <Vidro className="barra-vidro pointer-events-auto mx-auto max-w-md rounded-full p-1.5">
          <nav aria-label="Principal" className="relative grid grid-cols-5">
            {barra.map((m) => (
              <Link key={m.to} to={m.to} onClick={() => setMais(false)} data-ativo={alvoBarra === m.to} aria-current={m.to === destino ? 'page' : undefined} className={cx('relative h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors', alvoBarra === m.to ? 'text-acento-texto font-semibold' : 'text-fraco')}>
                <m.I className="size-5" /> {m.t}
                <Selo n={selo[m.to]} className="!absolute top-0.5 left-1/2 ml-1.5 !h-[18px] !min-w-[18px] !px-1 !text-[10px]" />
              </Link>
            ))}
            <button onClick={() => setMais(!mais)} data-ativo={alvoBarra === 'mais'} aria-expanded={mais} className={cx('relative h-14 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors', alvoBarra === 'mais' ? 'text-acento-texto font-semibold' : 'text-fraco')}>
              {mais ? <X className="size-5" /> : <Ellipsis className="size-5" />} Mais
              <Selo n={seloResto} className="!absolute top-0.5 left-1/2 ml-1.5 !h-[18px] !min-w-[18px] !px-1 !text-[10px]" />
            </button>
            <Lente alvo={alvoBarra} curva={false} />
          </nav>
        </Vidro>
      </div>
    </div>
  )
}
