import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Barra, Grafico, type Trecho } from '../components/Grafico'
import { semMovimento } from '../components/movimento'
import { useAuth, useTabela } from '../lib/auth'
import { useFiltro } from '../lib/filtro'
import type { Venda } from '../lib/types'
import { Cabecalho, Cartao, Dinheiro, Pilulas, TituloCartao, cx } from '../components/ui'
import { Exportar, type BlocoExportar, type DocExportar } from '../components/Exportar'
import { calcPA, compact, data, decimal, diaLocal, diaMes, dinheiro, hoje, inicioPeriodo, numero, pct, pecasVenda, totalVenda } from '../lib/format'

type Per = '7' | '30' | '90' | '180'
type Ver = 'receita' | 'vendas' | 'ticket' | 'pa' | 'pm'

const soma = (l: Venda[]) => l.reduce((s, v) => s + totalVenda(v), 0)
const pecas = (l: Venda[]) => l.reduce((s, v) => s + pecasVenda(v), 0)
const MEDIDAS: Record<Ver, { t: string; botao: string; f: (l: Venda[]) => number; fmt: (v: number) => string; curto: (v: number) => string }> = {
  receita: { t: 'Receita', botao: 'Receita', f: soma, fmt: dinheiro, curto: compact },
  vendas: { t: 'Vendas fechadas', botao: 'Vendas', f: (l) => l.length, fmt: numero, curto: numero },
  ticket: { t: 'Ticket médio', botao: 'Ticket médio', f: (l) => (l.length ? soma(l) / l.length : 0), fmt: dinheiro, curto: compact },
  pa: { t: 'Peças por atendimento', botao: 'PA', f: calcPA, fmt: (v) => decimal(v, 2), curto: (v) => decimal(v, 1) },
  pm: { t: 'Preço médio por peça', botao: 'Preço por peça', f: (l) => soma(l) / Math.max(1, pecas(l)), fmt: dinheiro, curto: compact },
}

export function Relatorios() {
  const { pode } = useAuth()
  const { pega, muda } = useFiltro()
  const vendas = useTabela('vendas')
  const produtos = useTabela('produtos')
  const usuarios = useTabela('usuarios')
  const contatos = useTabela('contatos')
  const negocios = useTabela('negocios')
  const funis = useTabela('funis')
  const pedidoPer = pega('periodo', '180'), pedidoVer = pega('ver', 'receita')
  const per = (['7', '30', '90', '180'].includes(pedidoPer) ? pedidoPer : '180') as Per
  const fechamento = pedidoVer === 'fechamento'
  const ver = (pedidoVer in MEDIDAS ? pedidoVer : 'receita') as Ver
  const M = MEDIDAS[ver]
  const [trecho, setTrecho] = useState<Trecho>(null)
  const alvo = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!fechamento) return
    // depois que a página nova termina de entrar
    const t = setTimeout(() => alvo.current?.scrollIntoView({ block: 'center', behavior: semMovimento() ? 'instant' : 'smooth' }), 260)
    return () => clearTimeout(t)
  }, [fechamento])

  const r = useMemo(() => {
    const n = Number(per), limite = inicioPeriodo(n)
    const vs = vendas.filter((v) => v.status !== 'cancelada' && v.data >= limite)

    // dia a dia em uma semana, semana a semana até 90 dias, mês a mês em 6 meses
    const grupos: { de: string; ate: string; rotulo: string; l: Venda[] }[] = []
    if (n > 90) {
      const [a, m] = limite.split('-').map(Number)
      for (let i = 0; ; i++) {
        const k = diaLocal(new Date(a, m - 1 + i, 1)), fim = diaLocal(new Date(a, m + i, 0))
        if (k > hoje()) break
        grupos.push({ de: k < limite ? limite : k, ate: fim, rotulo: new Date(k + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '').replace(' de ', ' '), l: [] })
      }
    } else {
      const passo = n > 7 ? 7 : 1
      for (let fim = 0; fim < n; fim += passo) {
        const de = inicioPeriodo(Math.min(n, fim + passo)), ate = inicioPeriodo(fim + 1)
        grupos.unshift({ de, ate, rotulo: data(ate), l: [] })
      }
    }
    vs.forEach((v) => (grupos.find((g) => v.data >= g.de && v.data <= g.ate) ?? grupos[grupos.length - 1]).l.push(v))

    const vend = usuarios.map((u) => {
      const l = vs.filter((v) => v.vendedorId === u.id)
      return { u, l, total: soma(l), ticket: MEDIDAS.ticket.f(l), pa: calcPA(l), pm: MEDIDAS.pm.f(l), comissao: (soma(l) * u.comissao) / 100 }
    }).filter((x) => x.l.length || (x.u.cargo !== 'dono' && x.u.ativo))

    const prod = new Map<string, { qtd: number; receita: number; lucro: number }>()
    vs.forEach((v) => v.itens.forEach((i) => {
      const p = produtos.find((x) => x.id === i.produtoId)
      const x = prod.get(i.produtoId) ?? { qtd: 0, receita: 0, lucro: 0 }
      x.qtd += i.quantidade
      x.receita += i.quantidade * i.preco
      x.lucro += i.quantidade * (i.preco - (p?.custo ?? 0))
      prod.set(i.produtoId, x)
    }))
    const porProduto = [...prod.entries()].map(([id, x]) => ({ id, nome: produtos.find((p) => p.id === id)?.nome ?? 'Produto apagado', ...x })).sort((a, b) => b.receita - a.receita)

    const canais = new Map<string, number>()
    vs.forEach((v) => canais.set(v.canal, (canais.get(v.canal) ?? 0) + totalVenda(v)))
    const porCanal = [...canais.entries()].sort((a, b) => b[1] - a[1])

    const etapas = new Map(funis.flatMap((f) => f.etapas.map((e) => [e.id, e.tipo] as const)))
    const fim = negocios.filter((x) => diaLocal(x.atualizadoEm) >= limite)
    const ganhos = fim.filter((x) => etapas.get(x.etapaId) === 'ganho'), perdidos = fim.filter((x) => etapas.get(x.etapaId) === 'perdido')
    const taxa = (g: number, p: number) => (g + p ? g / (g + p) : 0)
    const porTaxa = usuarios.map((u) => {
      const g = ganhos.filter((x) => x.responsavelId === u.id).length, p = perdidos.filter((x) => x.responsavelId === u.id).length
      return { u, g, p, taxa: taxa(g, p) }
    }).filter((x) => x.g + x.p).sort((a, b) => b.taxa - a.taxa || b.g - a.g)
    const motivos = new Map<string, number>()
    perdidos.forEach((x) => motivos.set(x.motivoPerda || 'Sem motivo', (motivos.get(x.motivoPerda || 'Sem motivo') ?? 0) + 1))

    const origem = new Map<string, { leads: number; clientes: number }>()
    contatos.filter((c) => !c.importado && diaLocal(c.criadoEm) >= limite).forEach((c) => {
      const o = origem.get(c.origem) ?? { leads: 0, clientes: 0 }
      o.leads++
      if (c.status === 'cliente') o.clientes++
      origem.set(c.origem, o)
    })
    const porOrigem = [...origem.entries()].map(([o, x]) => ({ origem: o, ...x, taxa: x.clientes / x.leads })).sort((a, b) => b.leads - a.leads)

    return { vs, grupos, vend, porProduto, porCanal, porMotivo: [...motivos.entries()].sort((a, b) => b[1] - a[1]), porOrigem, ganhos: ganhos.length, perdidos: perdidos.length, taxa: taxa(ganhos.length, perdidos.length), porTaxa, receita: soma(vs), lucro: soma(vs) - vs.reduce((s, v) => s + v.itens.reduce((c, i) => c + i.quantidade * (produtos.find((p) => p.id === i.produtoId)?.custo ?? 0), 0), 0) }
  }, [per, vendas, produtos, usuarios, contatos, negocios, funis])

  const vend = [...r.vend].sort((a, b) => M.f(b.l) - M.f(a.l))
  const passo = Number(per) > 90 ? 'mês' : Number(per) > 7 ? 'semana' : 'dia'
  const de = trecho ? Math.min(...trecho) : 0, ate = trecho ? Math.max(...trecho) : r.grupos.length - 1
  const g0 = r.grupos[de], g1 = r.grupos[ate]
  const noTrecho = trecho ? r.grupos.slice(de, ate + 1).flatMap((g) => g.l) : r.vs
  const verVendas = trecho && g0 && g1 ? `/vendas?de=${g0.de}&ate=${g1.ate}` : `/vendas?periodo=${per}`
  const nomePer = `${diaMes(inicioPeriodo(Number(per)))} a ${diaMes(hoje())}`

  const blocos = {
    resumo: (): BlocoExportar => {
      const resumo: [string, string][] = [['Receita', dinheiro(r.receita)], ['Lucro bruto estimado', dinheiro(r.lucro)], ['Vendas fechadas', numero(r.vs.length)], ['Ticket médio', dinheiro(MEDIDAS.ticket.f(r.vs))], ['Peças por atendimento', decimal(calcPA(r.vs), 2)], ['Preço médio por peça', dinheiro(MEDIDAS.pm.f(r.vs))], ['Taxa de fechamento', pct(r.taxa, 0)], ['Contatos novos', numero(r.porOrigem.reduce((s, o) => s + o.leads, 0))]]
      return { titulo: 'Resumo', resumo, soResumo: true, colunas: [{ t: 'Medida' }, { t: 'Valor', num: true }], linhas: resumo }
    },
    tempo: (): BlocoExportar => ({
      titulo: `Resultado por ${passo}`,
      barras: r.grupos.map((g) => ({ rotulo: g.rotulo, valor: soma(g.l), texto: compact(soma(g.l)) })),
      colunas: [{ t: passo === 'mês' ? 'Mês' : passo === 'semana' ? 'Semana até' : 'Dia' }, { t: 'Vendas', num: true }, { t: 'Receita', dinheiro: true }, { t: 'Ticket médio', dinheiro: true }, { t: 'PA', num: true }, { t: 'Preço por peça', dinheiro: true }],
      linhas: r.grupos.map((g) => [g.rotulo, g.l.length, soma(g.l), MEDIDAS.ticket.f(g.l), calcPA(g.l), MEDIDAS.pm.f(g.l)]),
      total: ['Total', r.vs.length, r.receita, MEDIDAS.ticket.f(r.vs), calcPA(r.vs), MEDIDAS.pm.f(r.vs)],
    }),
    vendedores: (): BlocoExportar => ({
      titulo: 'Vendedores e comissões',
      colunas: [{ t: 'Vendedor' }, { t: 'Vendas', num: true }, { t: 'Receita', dinheiro: true }, { t: 'Ticket médio', dinheiro: true }, { t: 'PA', num: true }, { t: 'Comissão', dinheiro: true }],
      linhas: vend.map((v) => [v.u.nome, v.l.length, v.total, v.ticket, v.pa, v.comissao]),
      total: ['Total', vend.reduce((s, v) => s + v.l.length, 0), vend.reduce((s, v) => s + v.total, 0), '', '', vend.reduce((s, v) => s + v.comissao, 0)],
    }),
    produtos: (): BlocoExportar => ({
      titulo: 'Produtos que mais faturam',
      nota: 'Antes dos descontos dados na venda.',
      colunas: [{ t: 'Produto' }, { t: 'Quantidade', num: true }, { t: 'Receita', dinheiro: true }, { t: 'Lucro bruto', dinheiro: true }],
      linhas: r.porProduto.map((p) => [p.nome, p.qtd, p.receita, p.lucro]),
    }),
    fechamento: (): BlocoExportar => ({
      titulo: 'Taxa de fechamento',
      colunas: [{ t: 'Responsável' }, { t: 'Ganhos', num: true }, { t: 'Perdidos', num: true }, { t: 'Taxa', num: true }],
      linhas: r.porTaxa.map((x) => [x.u.nome, x.g, x.p, pct(x.taxa, 0)]),
      total: ['Total', r.ganhos, r.perdidos, pct(r.taxa, 0)],
    }),
    origens: (): BlocoExportar => ({
      titulo: 'Origem dos contatos',
      colunas: [{ t: 'Origem' }, { t: 'Contatos', num: true }, { t: 'Clientes', num: true }, { t: 'Conversão', num: true }],
      linhas: r.porOrigem.map((o) => [o.origem, o.leads, o.clientes, pct(o.taxa, 0)]),
    }),
    canais: (): BlocoExportar => ({ titulo: 'Receita por canal', colunas: [{ t: 'Canal' }, { t: 'Receita', dinheiro: true }], linhas: r.porCanal, total: ['Total', r.receita] }),
    motivos: (): BlocoExportar => ({ titulo: 'Por que perdemos negócios', colunas: [{ t: 'Motivo' }, { t: 'Negócios', num: true }], linhas: r.porMotivo }),
  }
  const doc = (...quais: (keyof typeof blocos)[]) => (): DocExportar => {
    const bs = quais.map((q) => blocos[q]())
    return { titulo: bs.length > 1 ? 'Relatório de vendas' : bs[0].titulo, sub: nomePer, blocos: bs }
  }
  const podeExportar = pode('apagar', 'vendas')
  const um = (q: keyof typeof blocos) => (podeExportar ? <Exportar compacto doc={doc(q)} /> : null)

  return (
    <div>
      <Cabecalho
        titulo="Relatórios"
        descricao={<>Receita de <Dinheiro valor={r.receita} className="text-texto" /> em {r.vs.length} vendas, com lucro bruto estimado de {dinheiro(r.lucro)} ({r.receita ? pct(r.lucro / r.receita, 0) : '0%'}).</>}
        acoes={
          <>
            <Pilulas<Per> rotulo="Período" valor={per} onChange={(p) => { setTrecho(null); muda({ periodo: p }) }} opcoes={[{ v: '7', t: '7 dias' }, { v: '30', t: '30 dias' }, { v: '90', t: '90 dias' }, { v: '180', t: '6 meses' }]} />
            {podeExportar && <Exportar doc={doc('resumo', 'tempo', 'vendedores', 'produtos', 'fechamento', 'origens', 'canais', 'motivos')} />}
          </>
        }
      />

      <Cartao className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Pilulas<Ver> rotulo="O que ver no gráfico" valor={ver} onChange={(v) => { setTrecho(null); muda({ ver: v }) }} opcoes={(Object.keys(MEDIDAS) as Ver[]).map((v) => ({ v, t: MEDIDAS[v].botao }))} />
          <Link to={verVendas} className="atalho text-[13px] text-fraco hover:text-texto transition-colors">{trecho ? 'Ver as vendas do trecho' : 'Ver as vendas'} <ArrowUpRight className="size-3.5" /></Link>
        </div>
        <p className="font-display text-[clamp(30px,4vw,46px)] leading-none mt-5 tnum">{M.fmt(M.f(noTrecho))}</p>
        <p className="mt-2 text-[13px] text-fraco tnum min-h-5">
          {trecho && g0 && g1 ? `${M.t}, ${data(g0.de)} a ${data(g1.ate > hoje() ? hoje() : g1.ate)}, em ${noTrecho.length} vendas` : `${M.t} por ${passo}. Arraste no gráfico para ver só um trecho.`}
        </p>
        <div className="h-64 mt-4">
          <Grafico key={per + ver} valores={r.grupos.length < 9} dados={r.grupos.map((g) => ({ rotulo: g.rotulo, valor: M.f(g.l) }))} trecho={trecho} onTrecho={setTrecho} formato={M.curto} rotulo={`${M.t} por ${passo}`} />
        </div>
      </Cartao>

      <div className="cascata grid gap-4 xl:grid-cols-2 mt-4">
        <Cartao>
          <TituloCartao acao={um('vendedores')}>Vendedores e comissões</TituloCartao>
          <TabelaSimples
            cab={['Vendedor', 'Vendas', 'Receita', 'Ticket', 'PA', 'Preço/peça', 'Comissão']}
            forte={{ receita: 2, vendas: 1, ticket: 3, pa: 4, pm: 5 }[ver]}
            linhas={vend.map((v) => ({ para: `/vendas?vendedor=${v.u.id}&periodo=${per}`, c: [v.u.nome, v.l.length, compact(v.total), compact(v.ticket), v.l.length ? decimal(v.pa, 1) : '—', compact(v.pm), dinheiro(v.comissao)] }))}
          />
        </Cartao>
        <Cartao>
          <TituloCartao acao={um('produtos')}>Produtos que mais faturam</TituloCartao>
          <TabelaSimples cab={['Produto', 'Qtd.', 'Receita', 'Lucro']} linhas={r.porProduto.slice(0, 8).map((p) => ({ para: `/vendas?produto=${p.id}&periodo=${per}`, c: [p.nome, p.qtd, compact(p.receita), compact(p.lucro)] }))} />
        </Cartao>
        <div ref={alvo} className="scroll-mt-24">
          <Cartao className={cx('h-full', fechamento && '!border-acento/70')}>
            <TituloCartao acao={um('fechamento')}>Taxa de fechamento</TituloCartao>
            <p className="px-5 pb-3 flex items-baseline gap-3">
              <span className="font-display text-4xl leading-none">{pct(r.taxa, 0)}</span>
              <span className="text-sm text-fraco">{r.ganhos} {r.ganhos === 1 ? 'negócio ganho' : 'negócios ganhos'} e {r.perdidos} {r.perdidos === 1 ? 'perdido' : 'perdidos'}</span>
            </p>
            <TabelaSimples cab={['Responsável', 'Ganhos', 'Perdidos', 'Taxa']} linhas={r.porTaxa.map((x) => ({ para: `/funil?responsavel=${x.u.id}`, c: [x.u.nome, x.g, x.p, pct(x.taxa, 0)] }))} />
          </Cartao>
        </div>
        <Cartao>
          <TituloCartao acao={um('motivos')}>Por que perdemos negócios</TituloCartao>
          <Barras dados={r.porMotivo} formato={numero} vermelho para={(m) => `/funil?motivo=${encodeURIComponent(m)}&periodo=${per}`} />
        </Cartao>
        <Cartao>
          <TituloCartao acao={um('origens')}>Origem dos contatos novos e quanto vira cliente</TituloCartao>
          <TabelaSimples cab={['Origem', 'Contatos', 'Clientes', 'Conversão']} linhas={r.porOrigem.map((o) => ({ para: `/contatos?origem=${encodeURIComponent(o.origem)}&periodo=${per}`, c: [o.origem, o.leads, o.clientes, pct(o.taxa, 0)] }))} />
        </Cartao>
        <Cartao>
          <TituloCartao acao={um('canais')}>Receita por canal</TituloCartao>
          <Barras dados={r.porCanal} formato={compact} para={(c) => `/vendas?canal=${encodeURIComponent(c)}&periodo=${per}`} />
        </Cartao>
      </div>
    </div>
  )
}

function TabelaSimples({ cab, linhas, forte }: { cab: string[]; linhas: { para: string; c: (string | number)[] }[]; forte?: number }) {
  if (!linhas.length) return <p className="px-5 pb-5 text-sm text-fraco">Nada neste período.</p>
  return (
    <div className="overflow-x-auto pb-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[13px] text-fraco2 border-b border-borda">
            {cab.map((c, i) => <th key={c} className={cx('font-normal h-9 whitespace-nowrap', i ? 'text-right px-3 last:pr-5' : 'text-left px-5', forte === i && 'text-acento-texto')}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.para} className="linha-link relative border-b border-borda/50 last:border-0 hover:bg-elevado transition-colors">
              {l.c.map((c, i) => <td key={i} className={cx('h-11', i ? 'text-right tnum px-3 last:pr-5 whitespace-nowrap' : 'px-5 truncate max-w-[220px]', i > 0 && (forte === i ? 'text-texto font-medium' : 'text-fraco'))}>{i ? c : <Link to={l.para} className="after:absolute after:inset-0">{c}</Link>}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Barras({ dados, formato, vermelho, para }: { dados: [string, number][]; formato: (v: number) => string; vermelho?: boolean; para: (t: string) => string }) {
  const max = Math.max(1, ...dados.map((d) => d[1]))
  if (!dados.length) return <p className="px-5 pb-5 text-sm text-fraco">Nada neste período.</p>
  return (
    <div className="px-3 pb-4 flex flex-col">
      {dados.map(([t, v], i) => (
        <Link key={t} to={para(t)} className="grid grid-cols-[minmax(90px,130px)_1fr_64px] items-center gap-3 text-sm px-2 py-1.5 rounded-lg hover:bg-elevado transition-colors">
          <span className="text-fraco truncate">{t}</span>
          <div className="h-5 rounded-md bg-elevado overflow-hidden"><Barra v={v / max} atraso={i} className={vermelho ? 'bg-perigo/85' : 'bg-grafico'} /></div>
          <span className="text-right tnum">{formato(v)}</span>
        </Link>
      ))}
    </div>
  )
}
