import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { nomeCargo } from '../lib/perm'
import { Avatar, BotaoTema, cx } from './ui'
import { hoje } from '../lib/format'

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 535 400" className={className} aria-hidden>
      <path fill="#F01153" d="M0 0H250V92H200L70 400H22L90 92H0Z" />
      <path fill="#FEA502" d="M285 0H535V92H485L355 400H307L375 92H285Z" />
    </svg>
  )
}

const MENU = [
  { to: '/', t: 'Painel', fim: true },
  { to: '/conversas', t: 'Conversas' },
  { to: '/contatos', t: 'Contatos' },
  { to: '/funil', t: 'Funil' },
  { to: '/vendas', t: 'Vendas' },
  { to: '/produtos', t: 'Produtos' },
  { to: '/tarefas', t: 'Tarefas' },
  { to: '/equipe', t: 'Equipe' },
  { to: '/relatorios', t: 'Relatórios' },
  { to: '/ajustes', t: 'Ajustes' },
]

function MenuUsuario() {
  const { usuario, cargo, sair } = useAuth()
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  useEffect(() => {
    const f = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setAberto(false)
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [])
  if (!usuario || !cargo) return null
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-haspopup="menu" className="flex items-center gap-2.5 rounded-full pl-1 pr-3 h-10 hover:bg-elevado transition-colors">
        <Avatar nome={usuario.nome} />
        <span className="hidden sm:flex flex-col items-start leading-tight">
          <span className="text-[13px] font-medium">{usuario.nome.split(' ')[0]}</span>
          <span className="text-[11px] text-fraco">{nomeCargo[cargo]}</span>
        </span>
      </button>
      {aberto && (
        <div role="menu" className="absolute right-0 top-12 z-40 w-60 rounded-cx bg-elevado border border-borda p-1.5 anima-entra shadow-[var(--sombra)]">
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
        </div>
      )}
    </div>
  )
}

export function Layout() {
  const { empresa, sessao, abrirEmpresa, usuario, cargo } = useAuth()
  const conversas = useTabela('conversas')
  const tarefas = useTabela('tarefas')
  const [menuMovel, setMenuMovel] = useState(false)
  const loc = useLocation()
  useEffect(() => setMenuMovel(false), [loc.pathname])

  const aguardando = conversas.filter((c) => c.status === 'aguardando').length
  const atrasadas = tarefas.filter((t) => !t.feita && t.vence < hoje() && (usuario?.cargo !== 'vendedor' || t.responsavelId === usuario.id)).length
  const selo: Record<string, number> = { '/conversas': aguardando, '/tarefas': atrasadas }

  const links = (
    <>
      {MENU.filter((m) => cargo !== 'vendedor' || m.to !== '/relatorios').map((m) => (
        <NavLink
          key={m.to}
          to={m.to}
          end={m.fim}
          className={({ isActive }) =>
            cx('relative inline-flex items-center gap-2 h-9 rounded-full px-3.5 text-[13px] transition-colors whitespace-nowrap', isActive ? 'bg-texto text-fundo font-medium' : 'text-fraco hover:text-texto hover:bg-elevado')
          }
        >
          {cargo === 'vendedor' && m.to === '/equipe' ? 'Minha meta' : m.t}
          {selo[m.to] ? <span className="tnum min-w-5 h-5 px-1.5 rounded-full bg-perigo text-white text-[11px] font-semibold grid place-items-center">{selo[m.to]}</span> : null}
        </NavLink>
      ))}
    </>
  )

  return (
    <div className="min-h-dvh flex flex-col">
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
      <header className="sticky top-0 z-30 bg-fundo/85 backdrop-blur-xl border-b border-borda">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 h-16 flex items-center gap-4">
          <NavLink to="/" className="flex items-center gap-3 shrink-0" aria-label="Início">
            <Logo className="h-6 w-auto" />
            <span className="hidden md:block leading-tight">
              <span className="block text-[13px] font-semibold">{empresa?.nome ?? 'Sistema CRM T2C'}</span>
              <span className="block text-[11px] text-fraco2">Sistema CRM T2C</span>
            </span>
          </NavLink>
          <nav aria-label="Principal" className="hidden xl:flex items-center gap-0.5 mx-auto">
            {links}
          </nav>
          <div className="ml-auto xl:ml-0 flex items-center gap-2">
            <BotaoTema />
            <MenuUsuario />
            <button className="xl:hidden inline-grid size-10 place-items-center rounded-full hover:bg-elevado" onClick={() => setMenuMovel(!menuMovel)} aria-label="Abrir menu" aria-expanded={menuMovel}>
              {menuMovel ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menuMovel && (
          <nav aria-label="Principal" className="xl:hidden border-t border-borda px-4 py-3 flex flex-wrap gap-1 anima-entra">
            {links}
          </nav>
        )}
      </header>
      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-8 py-8">
        <Outlet />
      </main>
    </div>
  )
}
