import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useCores } from '../lib/tema'
import { Download } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import { Botao, Cabecalho, Cartao, Dinheiro, Pilulas, TituloCartao } from '../components/ui'
import { baixarCSV, calcPA, compact, decimal, dinheiro, pct, totalVenda } from '../lib/format'

type Per = '30' | '90' | '180'

export function Relatorios() {
  const { sessao, pode } = useAuth()
  const vendas = useTabela('vendas')
  const produtos = useTabela('produtos')
  const usuarios = useTabela('usuarios')
  const contatos = useTabela('contatos')
  const negocios = useTabela('negocios')
  const funis = useTabela('funis')
  const [per, setPer] = useState<Per>('180')
  const cor = useCores()

  const r = useMemo(() => {
    const limite = new Date(Date.now() - Number(per) * 86400000).toISOString().slice(0, 10)
    const vs = vendas.filter((v) => v.status !== 'cancelada' && v.data >= limite)
    const meses = new Map<string, { mes: string; valor: number; qtd: number }>()
    vs.forEach((v) => {
      const k = v.data.slice(0, 7)
      const m = meses.get(k) ?? { mes: new Date(k + '-15').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', ''), valor: 0, qtd: 0 }
      m.valor += totalVenda(v)
      m.qtd++
      meses.set(k, m)
    })
    const porMes = [...meses.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, m]) => m)

    const vend = usuarios.filter((u) => u.cargo !== 'dono').map((u) => {
      const l = vs.filter((v) => v.vendedorId === u.id)
      const total = l.reduce((s, v) => s + totalVenda(v), 0)
      return { nome: u.nome, qtd: l.length, total, ticket: l.length ? total / l.length : 0, pa: calcPA(l), comissao: (total * u.comissao) / 100 }
    }).sort((a, b) => b.total - a.total)

    const prod = new Map<string, { qtd: number; receita: number; lucro: number }>()
    vs.forEach((v) => v.itens.forEach((i) => {
      const p = produtos.find((x) => x.id === i.produtoId)
      const x = prod.get(i.produtoId) ?? { qtd: 0, receita: 0, lucro: 0 }
      x.qtd += i.quantidade
      x.receita += i.quantidade * i.preco
      x.lucro += i.quantidade * (i.preco - (p?.custo ?? 0))
      prod.set(i.produtoId, x)
    }))
    const porProduto = [...prod.entries()].map(([id, x]) => ({ nome: produtos.find((p) => p.id === id)?.nome ?? 'Produto apagado', ...x })).sort((a, b) => b.receita - a.receita)

    const canais = new Map<string, number>()
    vs.forEach((v) => canais.set(v.canal, (canais.get(v.canal) ?? 0) + totalVenda(v)))
    const porCanal = [...canais.entries()].map(([canal, valor]) => ({ canal, valor })).sort((a, b) => b.valor - a.valor)

    const tipos = new Map(funis.flatMap((f) => f.etapas.map((e) => [e.id, e.tipo] as const)))
    const perdidos = negocios.filter((n) => tipos.get(n.etapaId) === 'perdido')
    const motivos = new Map<string, number>()
    perdidos.forEach((n) => motivos.set(n.motivoPerda || 'Sem motivo', (motivos.get(n.motivoPerda || 'Sem motivo') ?? 0) + 1))
    const porMotivo = [...motivos.entries()].sort((a, b) => b[1] - a[1])

    const origem = new Map<string, { leads: number; clientes: number }>()
    contatos.forEach((c) => {
      const o = origem.get(c.origem) ?? { leads: 0, clientes: 0 }
      o.leads++
      if (c.status === 'cliente') o.clientes++
      origem.set(c.origem, o)
    })
    const porOrigem = [...origem.entries()].map(([o, x]) => ({ origem: o, ...x, taxa: x.leads ? x.clientes / x.leads : 0 })).sort((a, b) => b.leads - a.leads)

    const receita = vs.reduce((s, v) => s + totalVenda(v), 0)
    const lucro = porProduto.reduce((s, p) => s + p.lucro, 0)
    return { porMes, vend, porProduto, porCanal, porMotivo, porOrigem, receita, lucro, qtd: vs.length }
  }, [per, vendas, produtos, usuarios, contatos, negocios, funis])

  const exportar = (nome: string, linhas: (string | number)[][]) => {
    baixarCSV(nome, linhas)
    db.registrar(sessao!, 'exportou', 'relatorios', nome)
  }
  const podeExportar = pode('apagar', 'vendas')
  const BotaoCsv = ({ f }: { f: () => void }) => (podeExportar ? <Botao tamanho="sm" variante="fantasma" icone={<Download className="size-3.5" />} onClick={f}>CSV</Botao> : null)

  return (
    <div>
      <Cabecalho
        titulo="Relatórios"
        descricao={<>Receita de <Dinheiro valor={r.receita} className="text-texto" /> em {r.qtd} vendas, com lucro bruto estimado de {dinheiro(r.lucro)} ({r.receita ? pct(r.lucro / r.receita, 0) : '0%'}).</>}
        acoes={<Pilulas rotulo="Período" valor={per} onChange={setPer} opcoes={[{ v: '30', t: '30 dias' }, { v: '90', t: '90 dias' }, { v: '180', t: '6 meses' }]} />}
      />

      <Cartao>
        <TituloCartao acao={<BotaoCsv f={() => exportar('receita-por-mes.csv', [['Mês', 'Vendas', 'Receita'], ...r.porMes.map((m) => [m.mes, m.qtd, m.valor.toFixed(2)])])} />}>Receita por mês</TituloCartao>
        <div className="h-72 px-3 pb-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r.porMes} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={cor.grade} />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} tick={{ fill: cor.fraco, fontSize: 12 }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fill: cor.fraco2, fontSize: 11 }} tickFormatter={(v) => compact(v)} width={48} />
              <Tooltip cursor={{ fill: cor.grade }} content={({ active, payload, label }) => (active && payload?.length ? <div className="rounded-lg bg-elevado border border-borda px-3 py-2 text-xs"><p className="text-fraco">{label}</p><p className="font-semibold tnum">{dinheiro(Number(payload[0].value))}</p></div> : null)} />
              <Bar dataKey="valor" fill={cor.grafico} radius={[6, 6, 0, 0]} maxBarSize={56} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Cartao>

      <div className="grid gap-4 xl:grid-cols-2 mt-4">
        <Cartao>
          <TituloCartao acao={<BotaoCsv f={() => exportar('vendedores.csv', [['Vendedor', 'Vendas', 'Receita', 'Ticket médio', 'Peças por atendimento (PA)', 'Comissão'], ...r.vend.map((v) => [v.nome, v.qtd, v.total.toFixed(2), v.ticket.toFixed(2), v.pa.toFixed(2), v.comissao.toFixed(2)])])} />}>Vendedores e comissões</TituloCartao>
          <TabelaSimples cab={['Vendedor', 'Vendas', 'Receita', 'Ticket', 'PA', 'Comissão']} linhas={r.vend.map((v) => [v.nome, v.qtd, compact(v.total), compact(v.ticket), v.qtd ? decimal(v.pa, 1) : '—', dinheiro(v.comissao)])} />
        </Cartao>
        <Cartao>
          <TituloCartao acao={<BotaoCsv f={() => exportar('produtos.csv', [['Produto', 'Quantidade', 'Receita', 'Lucro bruto'], ...r.porProduto.map((p) => [p.nome, p.qtd, p.receita.toFixed(2), p.lucro.toFixed(2)])])} />}>Produtos que mais faturam</TituloCartao>
          <TabelaSimples cab={['Produto', 'Qtd.', 'Receita', 'Lucro']} linhas={r.porProduto.slice(0, 8).map((p) => [p.nome, p.qtd, compact(p.receita), compact(p.lucro)])} />
        </Cartao>
        <Cartao>
          <TituloCartao>Origem dos contatos e quanto vira cliente</TituloCartao>
          <TabelaSimples cab={['Origem', 'Contatos', 'Clientes', 'Conversão']} linhas={r.porOrigem.map((o) => [o.origem, o.leads, o.clientes, pct(o.taxa, 0)])} />
        </Cartao>
        <div className="grid gap-4">
          <Cartao>
            <TituloCartao>Receita por canal</TituloCartao>
            <Barras dados={r.porCanal.map((c) => [c.canal, c.valor])} formato={compact} />
          </Cartao>
          <Cartao>
            <TituloCartao>Por que perdemos negócios</TituloCartao>
            <Barras dados={r.porMotivo} formato={(v) => String(v)} vermelho />
          </Cartao>
        </div>
      </div>
    </div>
  )
}

function TabelaSimples({ cab, linhas }: { cab: string[]; linhas: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto pb-2">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[13px] text-fraco2 border-b border-borda">
            {cab.map((c, i) => <th key={c} className={`font-normal h-9 px-5 ${i ? 'text-right' : 'text-left'}`}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, k) => (
            <tr key={k} className="border-b border-borda/50 last:border-0">
              {l.map((c, i) => <td key={i} className={`px-5 h-11 ${i ? 'text-right tnum text-fraco' : 'truncate max-w-[240px]'}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Barras({ dados, formato, vermelho }: { dados: [string, number][]; formato: (v: number) => string; vermelho?: boolean }) {
  const max = Math.max(1, ...dados.map((d) => d[1]))
  return (
    <div className="px-5 pb-5 flex flex-col gap-2">
      {dados.map(([t, v]) => (
        <div key={t} className="grid grid-cols-[120px_1fr_64px] items-center gap-3 text-sm">
          <span className="text-fraco truncate">{t}</span>
          <div className="h-5 rounded bg-elevado overflow-hidden"><div className={vermelho ? 'h-full bg-perigo/85' : 'h-full bg-grafico'} style={{ width: `${(v / max) * 100}%` }} /></div>
          <span className="text-right tnum">{formato(v)}</span>
        </div>
      ))}
    </div>
  )
}
