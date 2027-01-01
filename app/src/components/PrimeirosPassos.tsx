import { Link } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import { Cartao, cx, useAvisos } from './ui'

/** Guia de quem acabou de contratar. Some sozinho quando a pessoa conclui ou dispensa. */
export function PrimeirosPassos() {
  const { sessao, empresa, pode } = useAuth()
  const { tentar } = useAvisos()
  const produtos = useTabela('produtos'), contatos = useTabela('contatos'), vendas = useTabela('vendas'), usuarios = useTabela('usuarios')
  const [cfg] = useTabela('configs')
  if (!cfg || cfg.inicioFeito || !pode('editar', 'configs')) return null
  const passos = [
    { t: 'Complete os dados da empresa', d: 'Cidade, segmento e WhatsApp', feito: !!empresa?.cidade && !!empresa.whatsapp, para: '/ajustes' },
    { t: 'Traga seus produtos', d: 'De uma planilha ou um por um', feito: produtos.length > 0, para: '/importar?tipo=produtos' },
    { t: 'Traga seus clientes', d: 'Planilha ou agenda do celular', feito: contatos.length > 0, para: '/importar?tipo=contatos' },
    { t: 'Traga as vendas antigas', d: 'Os gráficos já nascem cheios', feito: vendas.length > 0, para: '/importar?tipo=vendas' },
    { t: 'Chame a equipe', d: 'Cada pessoa com o próprio acesso', feito: usuarios.length > 1, para: '/equipe' },
  ]
  // empresa que já está rodando não precisa do guia
  if (vendas.length > 0 && contatos.length > 0 && produtos.length > 0 && usuarios.length > 1) return null
  const feitos = passos.filter((p) => p.feito).length
  const atual = passos.findIndex((p) => !p.feito)
  return (
    <Cartao className="mb-9 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Vamos deixar o sistema com a sua cara</h2>
          <p className="text-sm text-fraco mt-0.5 tnum">{feitos} de {passos.length} passos prontos. A ordem é só uma sugestão.</p>
        </div>
        <button className="text-[13px] text-fraco hover:text-texto shrink-0 min-h-8" onClick={() => tentar(() => db.editar('configs', sessao!, cfg.id, { inicioFeito: true }, { silencioso: true }))}>Dispensar</button>
      </div>
      <ol className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {passos.map((p, i) => (
          <li key={p.t}>
            <Link to={p.para} className={cx('kpi group flex h-full flex-col gap-1 rounded-2xl p-4', i === atual ? 'bg-acento-suave' : 'bg-elevado')}>
              <span className={cx('grid size-7 place-items-center rounded-campo text-xs font-semibold mb-2', p.feito ? 'bg-acento text-sobre-acento' : 'bg-suave text-texto')}>{p.feito ? <Check className="size-4" /> : i + 1}</span>
              <span className="text-sm font-medium">{p.t}</span>
              <span className="text-xs text-fraco">{p.d}</span>
              <ArrowRight className="size-4 mt-auto translate-y-1 text-fraco2 transition-transform group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
      </ol>
    </Cartao>
  )
}
