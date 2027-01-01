import { useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { irPara, linkEmpresa } from '../lib/endereco'
import { REMOTO } from '../lib/remoto'
import type { Empresa } from '../lib/types'
import { Botao, BotaoTema, Campo, Entrada } from '../components/ui'
import { Logo } from '../components/Layout'
import { Vidro } from '../components/vidro'
import { Cenario } from '../components/Cenario'

const DEMO: { slug: string | null; grupo: string; contas: string[][] }[] = [
  { slug: 'casa-aurora', grupo: 'Casa Aurora Móveis', contas: [['Marina', 'Dono', 'marina@aurora.demo'], ['Rafael', 'Gerente', 'rafael@aurora.demo'], ['Bianca', 'Vendedor', 'bianca@aurora.demo']] },
  { slug: 'vertice-academia', grupo: 'Vértice Academia', contas: [['Carlos', 'Dono', 'carlos@vertice.demo'], ['Thiago', 'Vendedor', 'thiago@vertice.demo']] },
  { slug: 'empresa-nova', grupo: 'Empresa nova, do zero', contas: [['Você', 'Dono', 'conta@nova.demo']] },
  { slug: null, grupo: 'T2C', contas: [['Equipe T2C', 'Admin', 'admin@t2c.demo']] },
]

type EmpresaPublica = Pick<Empresa, 'id' | 'nome' | 'slug' | 'ativo'>

/**
 * Com empresa: é a página de entrada daquela empresa (dominio.com/nome-da-empresa) e só aceita quem é de lá.
 * Sem empresa: página inicial, para a equipe T2C. Quem é de uma empresa e entra por aqui vai para o endereço dela.
 */
export function Login({ empresa }: { empresa: EmpresaPublica | null }) {
  const { entrar, sessao, usuario, sair, abrirEmpresa } = useAuth()
  const entrarSuporte = () => empresa && abrirEmpresa(empresa.id)
  const admin = usuario?.cargo === 'admin'
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')

  const [entrando, setEntrando] = useState(false)
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (entrando) return
    setEntrando(true)
    const r = await entrar(email, senha, empresa?.id ?? null)
    setEntrando(false)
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
        {empresa ? (
          <h1 className="relative font-display text-[clamp(40px,5.6vw,84px)] leading-[0.98] max-w-[12ch] my-8 break-words">{empresa.nome}</h1>
        ) : (
          <h1 className="relative font-display text-[clamp(40px,5.6vw,84px)] leading-[0.98] max-w-[11ch] my-8">Tudo da sua empresa num lugar só.</h1>
        )}
        <Vidro className="max-w-md rounded-2xl px-5 py-4 text-[15px] font-medium">Conversas do WhatsApp, clientes, funil, vendas, estoque e equipe. Cada empresa vê só os próprios dados.</Vidro>
      </section>

      <section className="relative flex items-center justify-center p-6 lg:py-8">
        <BotaoTema className="absolute top-6 right-6" />
        <Vidro className="vidro-cheio cascata w-full max-w-md rounded-cx p-6 sm:p-7">
          <Logo className="h-8 w-auto mb-8 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">{empresa ? `Entrar na ${empresa.nome}` : 'Entrar'}</h2>
          <p className="text-sm text-fraco mt-1 mb-6">
            {empresa ? 'Use o e-mail e a senha que sua empresa cadastrou.' : 'Cliente: entre pelo link da sua empresa. Se não souber o link, entre aqui com seu e-mail que levamos você até ela.'}
          </p>
          {empresa && sessao && usuario && (
            <div className="mb-5 rounded-cx border border-borda p-4 text-sm">
              {admin ? (
                <>
                  <p>Você está conectado como equipe T2C.</p>
                  <div className="flex gap-2 mt-3">
                    <Botao variante="primario" tamanho="sm" onClick={() => entrarSuporte()}>Entrar em modo suporte</Botao>
                    <Botao tamanho="sm" onClick={() => irPara(null)}>Voltar ao painel</Botao>
                  </div>
                </>
              ) : (
                <>
                  <p>Você está conectado em outra empresa. Para usar esta, entre com uma conta daqui.</p>
                  <div className="flex gap-2 mt-3">
                    <Botao tamanho="sm" onClick={() => irPara(null)}>Voltar para a minha empresa</Botao>
                    <Botao variante="fantasma" tamanho="sm" onClick={sair}>Sair</Botao>
                  </div>
                </>
              )}
            </div>
          )}
          <form onSubmit={enviar} className="flex flex-col gap-4" noValidate>
            <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErro('') }} required />}</Campo>
            <Campo rotulo="Senha" erro={erro}>
              {(id) => <Entrada id={id} type="password" autoComplete="current-password" value={senha} onChange={(e) => { setSenha(e.target.value); setErro('') }} required />}
            </Campo>
            <Botao variante="primario" type="submit" className="mt-2 h-11" disabled={entrando}>
              {entrando ? 'Entrando…' : 'Entrar'}
            </Botao>
          </form>

          {!REMOTO && DEMO.some((g) => !empresa || g.slug === empresa.slug) && <div className="mt-6 rounded-cx border border-borda p-4">
            <p className="text-[13px] text-fraco mb-3">
              Contas de demonstração, senha <span className="text-texto font-medium">demo123</span>. Clique para preencher.
            </p>
            <div className="flex flex-col gap-3">
              {DEMO.filter((g) => !empresa || g.slug === empresa.slug).map((g) => (
                <div key={g.grupo}>
                  <p className="text-xs text-fraco2 mb-1.5">
                    {g.grupo}
                    {!empresa && g.slug && (
                      <a href={linkEmpresa(g.slug)} className="ml-2 underline underline-offset-2 hover:text-texto">abrir o link da empresa</a>
                    )}
                  </p>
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
          </div>}
          {!REMOTO && <p className="mt-4 text-xs text-fraco2">Versão de demonstração: os dados são fictícios e ficam salvos só neste navegador.</p>}
        </Vidro>
      </section>
    </div>
  )
}
