import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { Botao, BotaoTema, Campo, Entrada } from '../components/ui'
import { Logo } from '../components/Layout'
import { Vidro } from '../components/vidro'
import { Cenario } from '../components/Cenario'

const DEMO = [
  { grupo: 'Casa Aurora Móveis', contas: [['Marina', 'Dono', 'marina@aurora.demo'], ['Rafael', 'Gerente', 'rafael@aurora.demo'], ['Bianca', 'Vendedor', 'bianca@aurora.demo']] },
  { grupo: 'Vértice Academia', contas: [['Carlos', 'Dono', 'carlos@vertice.demo'], ['Thiago', 'Vendedor', 'thiago@vertice.demo']] },
  { grupo: 'Empresa nova, do zero', contas: [['Você', 'Dono', 'conta@nova.demo']] },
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
    <div className="cenario-cheio relative min-h-dvh grid lg:grid-cols-[1.1fr_1fr]">
      <Cenario lugar="/login" />
      <section className="relative overflow-hidden p-8 lg:p-12 lg:h-dvh lg:sticky lg:top-0 flex flex-col justify-between gap-10 min-h-[320px]">
        <div className="relative flex items-center gap-3">
          <Logo className="h-7 w-auto" />
          <span className="text-sm font-semibold">Sistema CRM T2C</span>
        </div>
        <h1 className="relative font-display text-[clamp(40px,5.6vw,84px)] leading-[0.98] max-w-[11ch] my-8">Tudo da sua empresa num lugar só.</h1>
        <Vidro className="max-w-md rounded-2xl px-5 py-4 text-[15px] font-medium">Conversas do WhatsApp, clientes, funil, vendas, estoque e equipe. Cada empresa vê só os próprios dados.</Vidro>
      </section>

      <section className="relative flex items-center justify-center p-6 lg:py-8">
        <BotaoTema className="absolute top-6 right-6" />
        <Vidro className="vidro-cheio cascata w-full max-w-md rounded-cx p-6 sm:p-7">
          <Logo className="h-8 w-auto mb-8 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">Entrar</h2>
          <p className="text-sm text-fraco mt-1 mb-6">Use o e-mail e a senha que sua empresa cadastrou.</p>
          <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
            <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErro('') }} required />}</Campo>
            <Campo rotulo="Senha" erro={erro}>
              {(id) => <Entrada id={id} type="password" autoComplete="current-password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro('') }} required />}
            </Campo>
            <Botao variante="primario" type="submit" className="mt-2 h-11">
              Entrar
            </Botao>
          </form>

          <div className="mt-6 rounded-cx border border-borda p-4">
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
        </Vidro>
      </section>
    </div>
  )
}
