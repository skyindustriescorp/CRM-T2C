import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { Botao, Campo, Entrada } from '../components/ui'
import { Logo } from '../components/Layout'

const DEMO = [
  { grupo: 'Casa Aurora Móveis', contas: [['Marina', 'Dono', 'marina@aurora.demo'], ['Rafael', 'Gerente', 'rafael@aurora.demo'], ['Bianca', 'Vendedor', 'bianca@aurora.demo']] },
  { grupo: 'Vértice Academia', contas: [['Carlos', 'Dono', 'carlos@vertice.demo'], ['Thiago', 'Vendedor', 'thiago@vertice.demo']] },
  { grupo: 'T2C', contas: [['Equipe T2C', 'Admin', 'admin@t2c.demo']] },
]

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
      <section className="relative overflow-hidden bg-ambar text-carvao p-8 sm:p-12 flex flex-col justify-between min-h-[320px]">
        <div className="flex items-center gap-3">
          <svg viewBox="0 0 535 400" className="h-7 w-auto" aria-hidden>
            <path fill="#0D0D0D" d="M0 0H250V92H200L70 400H22L90 92H0Z" />
            <path fill="#0D0D0D" d="M285 0H535V92H485L355 400H307L375 92H285Z" />
          </svg>
          <span className="text-sm font-semibold">Sistema CRM T2C</span>
        </div>
        <h1 className="font-display text-[clamp(40px,6.4vw,96px)] leading-[0.9] tracking-[-0.03em] max-w-[11ch]">Tudo da sua empresa num lugar só.</h1>
        <p className="text-[15px] max-w-md font-medium">Conversas do WhatsApp, clientes, funil, vendas, estoque e equipe. Cada empresa vê só os próprios dados.</p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <Logo className="h-8 w-auto mb-8 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">Entrar</h2>
          <p className="text-sm text-cinza mt-1 mb-8">Use o e-mail e a senha que sua empresa cadastrou.</p>
          <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
            <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErro('') }} required />}</Campo>
            <Campo rotulo="Senha" erro={erro}>
              {(id) => <Entrada id={id} type="password" autoComplete="current-password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro('') }} required />}
            </Campo>
            <Botao variante="primario" type="submit" className="mt-2 h-11">
              Entrar
            </Botao>
          </form>

          <div className="mt-10 rounded-cx border border-linha p-4">
            <p className="text-[13px] text-cinza mb-3">
              Contas de demonstração, senha <span className="text-papel font-medium">demo123</span>. Clique para preencher.
            </p>
            <div className="flex flex-col gap-3">
              {DEMO.map((g) => (
                <div key={g.grupo}>
                  <p className="text-xs text-cinza2 mb-1.5">{g.grupo}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.contas.map(([n, c, e]) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => { setEmail(e); setSenha('demo123'); setErro('') }}
                        className="h-8 rounded-full border border-linha px-3 text-xs text-cinza hover:text-papel hover:border-cinza2 transition-colors"
                      >
                        {n} <span className="text-cinza2">{c}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 text-xs text-cinza2">Versão de demonstração: os dados são fictícios e ficam salvos só neste navegador.</p>
        </div>
      </section>
    </div>
  )
}
