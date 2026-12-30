import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { Botao, BotaoTema, Campo, Entrada } from '../components/ui'
import { Logo } from '../components/Layout'
import { Vidro } from '../components/vidro'
import { semMovimento } from '../components/movimento'

const DEMO = [
  { grupo: 'Casa Aurora Móveis', contas: [['Marina', 'Dono', 'marina@aurora.demo'], ['Rafael', 'Gerente', 'rafael@aurora.demo'], ['Bianca', 'Vendedor', 'bianca@aurora.demo']] },
  { grupo: 'Vértice Academia', contas: [['Carlos', 'Dono', 'carlos@vertice.demo'], ['Thiago', 'Vendedor', 'thiago@vertice.demo']] },
  { grupo: 'T2C', contas: [['Equipe T2C', 'Admin', 'admin@t2c.demo']] },
]

/** Colunas que respiram devagar e sobem perto do mouse. */
function Colunas() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!
    const barras = [...el.children] as HTMLElement[]
    const base = barras.map((_, i) => 0.3 + 0.42 * (i / barras.length) + 0.1 * Math.sin(i * 1.9))
    const atual = barras.map(() => 0)
    let mouse = -1, quadro = 0
    const pintar = (t: number) => {
      barras.forEach((b, i) => {
        const perto = mouse < 0 ? 0 : Math.exp(-(((i + 0.5) / barras.length - mouse) ** 2) / 0.012)
        const alvo = Math.min(1, base[i] + 0.07 * Math.sin(t / 1400 + i * 0.7) + 0.3 * perto)
        atual[i] += (alvo - atual[i]) * 0.07
        b.style.transform = `translateY(${(1 - atual[i]) * 100}%)`
      })
      quadro = requestAnimationFrame(pintar)
    }
    if (semMovimento()) {
      barras.forEach((b, i) => (b.style.transform = `translateY(${(1 - base[i]) * 100}%)`))
      return
    }
    const mover = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width
      mouse = x >= 0 && x <= 1 && e.pointerType === 'mouse' ? x : -1
    }
    window.addEventListener('pointermove', mover)
    quadro = requestAnimationFrame(pintar)
    return () => {
      window.removeEventListener('pointermove', mover)
      cancelAnimationFrame(quadro)
    }
  }, [])
  return (
    <div ref={ref} aria-hidden className="absolute inset-x-0 bottom-0 h-[62%] flex gap-[1.1%] px-[3%] overflow-hidden">
      {Array.from({ length: 18 }, (_, i) => (
        <span key={i} className="flex-1 rounded-t-[clamp(6px,1vw,16px)] will-change-transform" style={{ background: i === 17 ? '#5fd3a2' : 'rgba(255,255,255,.09)', transform: 'translateY(100%)' }} />
      ))}
    </div>
  )
}

export function Login() {
  const { entrar } = useAuth()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const r = entrar(email, senha)
    if (r) setErro(r)
  }

  return (
    <div className="min-h-dvh grid lg:grid-cols-[1.1fr_1fr]">
      <section className="relative overflow-hidden bg-destaque text-white p-8 sm:p-12 flex flex-col justify-between min-h-[320px]">
        <Colunas />
        <div className="relative flex items-center gap-3">
          <Logo className="h-7 w-auto" />
          <span className="text-sm font-semibold">Sistema CRM T2C</span>
        </div>
        <h1 className="relative font-display text-[clamp(40px,6.4vw,96px)] leading-[0.9] tracking-[-0.03em] max-w-[11ch] my-8">Tudo da sua empresa num lugar só.</h1>
        <Vidro className="vidro-escuro max-w-md rounded-[22px] px-5 py-4 text-[15px] font-medium text-white/90">Conversas do WhatsApp, clientes, funil, vendas, estoque e equipe. Cada empresa vê só os próprios dados.</Vidro>
      </section>

      <section className="relative flex items-center justify-center p-6 sm:p-12">
        <BotaoTema className="absolute top-6 right-6" />
        <div className="cascata w-full max-w-sm">
          <Logo className="h-8 w-auto mb-8 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">Entrar</h2>
          <p className="text-sm text-fraco mt-1 mb-8">Use o e-mail e a senha que sua empresa cadastrou.</p>
          <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
            <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErro('') }} required />}</Campo>
            <Campo rotulo="Senha" erro={erro}>
              {(id) => <Entrada id={id} type="password" autoComplete="current-password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro('') }} required />}
            </Campo>
            <Botao variante="primario" type="submit" className="mt-2 h-11">
              Entrar
            </Botao>
          </form>

          <div className="mt-10 rounded-cx border border-borda p-4">
            <p className="text-[13px] text-fraco mb-3">
              Contas de demonstração, senha <span className="text-texto font-medium">demo123</span>. Clique para preencher.
            </p>
            <div className="flex flex-col gap-3">
              {DEMO.map((g) => (
                <div key={g.grupo}>
                  <p className="text-xs text-fraco2 mb-1.5">{g.grupo}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.contas.map(([n, c, e]) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => { setEmail(e); setSenha('demo123'); setErro('') }}
                        className="botao h-8 rounded-full border border-borda px-3 text-xs text-fraco hover:text-texto hover:border-fraco2 transition-colors"
                      >
                        {n} <span className="text-fraco2">{c}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 text-xs text-fraco2">Versão de demonstração: os dados são fictícios e ficam salvos só neste navegador.</p>
        </div>
      </section>
    </div>
  )
}
