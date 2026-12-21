import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, Cell } from 'recharts'
import { Plus, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { Avatar, Botao, Cabecalho, Cartao, Dinheiro, Etiqueta, Pilulas, TituloCartao, cx } from '../components/ui'
import { calcPA, compact, decimal, dinheiro, dinheiro0, hoje, numero, pct, pecasVenda, relativo, totalVenda } from '../lib/format'

type Periodo = '7' | '30' | '90' | '180'
const DIA = 86400000

function variacao(atual: number, antes: number) {
  if (!antes) return null
  return (atual - antes) / antes
}

function Delta({ v, inverter }: { v: number | null; inverter?: boolean }) {
  if (v == null || !isFinite(v)) return <span className="text-xs text-fraco2">sem comparação</span>
  const bom = inverter ? v < 0 : v >= 0
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-xs font-medium tnum', bom ? 'text-positivo-texto' : 'text-perigo-texto')}>
      {v >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
      {pct(Math.abs(v))}
    </span>
  )
}

export function Painel() {
  const { usuario, cargo } = useAuth()
  const nav = useNavigate()
  const [per, setPer] = useState<Periodo>('30')
  const vendasTodas = useTabela('vendas')
  const contatos = useTabela('contatos')
  const negocios = useTabela('negocios')
  const funis = useTabela('funis')
  const produtos = useTabela('produtos')
  const usuarios = useTabela('usuarios')
  const conversas = useTabela('conversas')
  const tarefas = useTabela('tarefas')

  const soMeu = cargo === 'vendedor'
  const vendas = useMemo(() => vendasTodas.filter((v) => v.status !== 'cancelada' && (!soMeu || v.vendedorId === usuario?.id)), [vendasTodas, soMeu, usuario])

  const d = useMemo(() => {
    const n = Number(per)
    const agora = Date.now()
    const ini = agora - n * DIA
    const iniAnt = ini - n * DIA
    const noPer = vendas.filter((v) => new Date(v.criadoEm).getTime() >= ini)
    const ant = vendas.filter((v) => {
      const t = new Date(v.criadoEm).getTime()
      return t >= iniAnt && t < ini
    })
    const soma = (l: typeof vendas) => l.reduce((s, v) => s + totalVenda(v), 0)
    const fat = soma(noPer)
    const fatAnt = soma(ant)
    const pecas = noPer.reduce((s, v) => s + pecasVenda(v), 0)
    const pecasAnt = ant.reduce((s, v) => s + pecasVenda(v), 0)

    // série do gráfico
    const semanal = n > 30
    const passo = semanal ? 7 : 1
    const baldes = Math.ceil(n / passo)
    const serie = Array.from({ length: baldes }, (_, i) => {
      const fim = agora - (baldes - 1 - i) * passo * DIA
      const comeco = fim - passo * DIA
      const valor = soma(noPer.filter((v) => {
        const t = new Date(v.criadoEm).getTime()
        return t > comeco && t <= fim
      }))
      const dt = new Date(fim)
      return { rotulo: dt.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', ''), valor }
    })

    const novos = contatos.filter((c) => new Date(c.criadoEm).getTime() >= ini && (!soMeu || c.responsavelId === usuario?.id)).length
    const novosAnt = contatos.filter((c) => {
      const t = new Date(c.criadoEm).getTime()
      return t >= iniAnt && t < ini && (!soMeu || c.responsavelId === usuario?.id)
    }).length

    // conversão do funil principal
    const etapasTipo = new Map(funis.flatMap((f) => f.etapas.map((e) => [e.id, e.tipo] as const)))
    const negPer = negocios.filter((x) => new Date(x.atualizadoEm).getTime() >= ini && (!soMeu || x.responsavelId === usuario?.id))
    const ganhos = negPer.filter((x) => etapasTipo.get(x.etapaId) === 'ganho').length
    const perdidos = negPer.filter((x) => etapasTipo.get(x.etapaId) === 'perdido').length

    // ranking
    const porVend = new Map<string, number>()
    noPer.forEach((v) => v.vendedorId && porVend.set(v.vendedorId, (porVend.get(v.vendedorId) ?? 0) + totalVenda(v)))
    const ranking = usuarios
      .filter((u) => (soMeu ? u.id === usuario?.id : u.cargo !== 'dono' && u.ativo))
      .map((u) => ({ u, valor: porVend.get(u.id) ?? 0, meta: (u.metaMensal * n) / 30 }))
      .sort((a, b) => b.valor - a.valor)

    // produtos mais vendidos
    const porProd = new Map<string, { qtd: number; valor: number }>()
    noPer.forEach((v) => v.itens.forEach((i) => {
      const p = porProd.get(i.produtoId) ?? { qtd: 0, valor: 0 }
      p.qtd += i.quantidade
      p.valor += i.quantidade * i.preco
      porProd.set(i.produtoId, p)
    }))
    const top = [...porProd.entries()].map(([id, x]) => ({ p: produtos.find((p) => p.id === id), ...x })).filter((x) => x.p).sort((a, b) => b.valor - a.valor).slice(0, 5)

    // origem dos contatos
    const porOrigem = new Map<string, number>()
    contatos.filter((c) => new Date(c.criadoEm).getTime() >= ini).forEach((c) => porOrigem.set(c.origem, (porOrigem.get(c.origem) ?? 0) + 1))
    const origens = [...porOrigem.entries()].sort((a, b) => b[1] - a[1])

    return { fat, fatAnt, serie, qtd: noPer.length, qtdAnt: ant.length, ticket: noPer.length ? fat / noPer.length : 0, ticketAnt: ant.length ? fatAnt / ant.length : 0, pa: calcPA(noPer), paAnt: calcPA(ant), pm: pecas ? fat / pecas : 0, pmAnt: pecasAnt ? fatAnt / pecasAnt : 0, pecas, novos, novosAnt, ganhos, perdidos, ranking, top, origens }
  }, [per, vendas, contatos, negocios, funis, usuarios, produtos, soMeu, usuario])

  const funil = funis[0]
  const porEtapa = funil
    ? funil.etapas.map((e) => {
        const l = negocios.filter((n) => n.funilId === funil.id && n.etapaId === e.id && (!soMeu || n.responsavelId === usuario?.id))
        return { e, qtd: l.length, valor: l.reduce((s, n) => s + n.valor, 0) }
      })
    : []
  const maxEtapa = Math.max(1, ...porEtapa.map((x) => x.valor))
  const semEstoque = produtos.filter((p) => p.tipo === 'produto' && p.ativo && p.estoque <= p.estoqueMinimo).sort((a, b) => a.estoque - b.estoque)
  const aguardando = conversas.filter((c) => c.status === 'aguardando')
  const minhasTarefas = tarefas.filter((t) => !t.feita && t.vence <= hoje() && (!soMeu || t.responsavelId === usuario?.id)).sort((a, b) => a.vence.localeCompare(b.vence))
  const nomeContato = (id: string | null) => contatos.find((c) => c.id === id)?.nome ?? 'Sem contato'
  const maxOrigem = Math.max(1, ...d.origens.map((o) => o[1]))
  const conversao = d.ganhos + d.perdidos ? d.ganhos / (d.ganhos + d.perdidos) : 0

  return (
    <div>
      <Cabecalho
        titulo={soMeu ? 'Seus números' : 'Painel'}
        descricao={`Olá, ${usuario?.nome.split(' ')[0]}. Os números abaixo são dos últimos ${per} dias${soMeu ? ' e mostram só as suas vendas' : ''}.`}
        acoes={
          <>
            <Pilulas<Periodo>
              rotulo="Período"
              valor={per}
              onChange={setPer}
              opcoes={[
                { v: '7', t: '7 dias' },
                { v: '30', t: '30 dias' },
                { v: '90', t: '90 dias' },
                { v: '180', t: '6 meses' },
              ]}
            />
            <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => nav('/vendas?nova=1')}>
              Nova venda
            </Botao>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {/* Destaque: faturamento */}
        <section className="md:col-span-2 xl:row-span-2 rounded-cx bg-destaque text-white p-6 flex flex-col min-h-[340px]">
          <div className="flex items-start justify-between gap-4">
            <div className="@container flex-1 min-w-0">
              <h2 className="text-sm font-semibold">Faturamento</h2>
              <p className="font-display whitespace-nowrap text-[clamp(30px,11.8cqw,64px)] leading-none tracking-[-0.03em] mt-3">
                <Dinheiro valor={d.fat} />
              </p>
              <p className="mt-2 text-[13px] font-medium flex items-center gap-2">
                {(() => {
                  const v = variacao(d.fat, d.fatAnt)
                  if (v == null) return 'Sem período anterior para comparar'
                  return (
                    <>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-white/15 text-white px-2 h-6 tnum">
                        {v >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                        {pct(Math.abs(v))}
                      </span>
                      contra os {per} dias anteriores ({dinheiro0(d.fatAnt)})
                    </>
                  )
                })()}
              </p>
            </div>
          </div>
          <div className="flex-1 min-h-[180px] mt-6 -mx-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.serie} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <XAxis dataKey="rotulo" tickLine={false} axisLine={false} tick={{ fill: '#ffffff', fontSize: 11, opacity: 0.6 }} interval="preserveStartEnd" minTickGap={24} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,.08)' }}
                  content={({ active, payload, label }) =>
                    active && payload?.length ? (
                      <div className="rounded-lg bg-white text-[#0e1a22] px-3 py-2 text-xs">
                        <p className="opacity-60">{label}</p>
                        <p className="font-semibold tnum">{dinheiro(Number(payload[0].value))}</p>
                      </div>
                    ) : null
                  }
                />
                <Bar dataKey="valor" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                  {d.serie.map((_, i) => (
                    <Cell key={i} fill={i === d.serie.length - 1 ? '#5fd3a2' : '#ffffff'} fillOpacity={i === d.serie.length - 1 ? 1 : 0.82} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <Kpi titulo="Vendas fechadas" valor={numero(d.qtd)} delta={variacao(d.qtd, d.qtdAnt)} />
        <Kpi titulo="Ticket médio" valor={<Dinheiro valor={d.ticket} />} delta={variacao(d.ticket, d.ticketAnt)} />
        <Kpi titulo="Peças por atendimento (PA)" valor={decimal(d.pa, 2)} delta={variacao(d.pa, d.paAnt)} />
        <Kpi titulo="Preço médio por peça" valor={<Dinheiro valor={d.pm} />} delta={variacao(d.pm, d.pmAnt)} />
        <Kpi titulo="Novos contatos" valor={numero(d.novos)} delta={variacao(d.novos, d.novosAnt)} />
        <Kpi titulo="Taxa de fechamento" valor={pct(conversao, 0)} rodape={`${d.ganhos} ganhos e ${d.perdidos} perdidos no funil`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mt-4">
        <Cartao className="xl:col-span-2">
          <TituloCartao acao={<Link to="/funil" className="text-[13px] text-fraco hover:text-texto">Abrir funil</Link>}>{funil ? `Funil: ${funil.nome}` : 'Funil'}</TituloCartao>
          <div className="px-5 pb-5 flex flex-col gap-2.5">
            {porEtapa.map(({ e, qtd, valor }) => (
              <div key={e.id} className="grid grid-cols-[140px_1fr_110px] items-center gap-4 text-sm">
                <span className="text-fraco truncate">{e.nome}</span>
                <div className="h-7 rounded-md bg-elevado overflow-hidden">
                  <div
                    className={cx('h-full rounded-md transition-[width] duration-500', e.tipo === 'perdido' ? 'bg-perigo/80' : e.tipo === 'ganho' ? 'bg-grafico' : 'bg-azul')}
                    style={{ width: `${Math.max(2, (valor / maxEtapa) * 100)}%` }}
                  />
                </div>
                <span className="text-right tnum">
                  <span className="font-medium">{compact(valor)}</span> <span className="text-fraco2 text-xs">· {qtd}</span>
                </span>
              </div>
            ))}
          </div>
        </Cartao>

        <Cartao>
          <TituloCartao acao={<Link to="/equipe" className="text-[13px] text-fraco hover:text-texto">{soMeu ? "Ver detalhes" : "Equipe"}</Link>}>{soMeu ? 'Sua meta' : 'Ranking de vendas'}</TituloCartao>
          <ol className="px-5 pb-4 flex flex-col">
            {d.ranking.slice(0, 5).map(({ u, valor, meta }, i) => (
              <li key={u.id} className={cx('flex items-center gap-3 py-2.5', i > 0 && 'border-t border-borda/60')}>
                <span className="w-4 text-xs text-fraco2 tnum">{i + 1}</span>
                <Avatar nome={u.nome} />
                <div className="flex-1 min-w-0">
                  <p className={cx('text-sm truncate', u.id === usuario?.id && 'text-acento-texto font-medium')}>{u.nome}</p>
                  {meta > 0 && (
                    <div className="mt-1 h-1 rounded-full bg-suave overflow-hidden" title={`${pct(valor / meta, 0)} da meta do período`}>
                      <div className="h-full bg-grafico" style={{ width: `${Math.min(100, (valor / meta) * 100)}%` }} />
                    </div>
                  )}
                </div>
                <span className="text-sm tnum font-medium">{compact(valor)}</span>
              </li>
            ))}
          </ol>
        </Cartao>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 mt-4">
        <Cartao>
          <TituloCartao>Mais vendidos</TituloCartao>
          <ul className="px-5 pb-4">
            {d.top.map((x, i) => (
              <li key={x.p!.id} className={cx('flex items-center justify-between gap-3 py-2.5 text-sm', i > 0 && 'border-t border-borda/60')}>
                <span className="truncate">{x.p!.nome}</span>
                <span className="tnum text-fraco shrink-0">{compact(x.valor)}</span>
              </li>
            ))}
            {!d.top.length && <li className="text-sm text-fraco py-2">Nenhuma venda no período.</li>}
          </ul>
        </Cartao>

        <Cartao>
          <TituloCartao acao={<Link to="/produtos" className="text-[13px] text-fraco hover:text-texto">Estoque</Link>}>Repor estoque</TituloCartao>
          <ul className="px-5 pb-4">
            {semEstoque.slice(0, 5).map((p, i) => (
              <li key={p.id} className={cx('flex items-center justify-between gap-3 py-2.5 text-sm', i > 0 && 'border-t border-borda/60')}>
                <span className="truncate">{p.nome}</span>
                {p.estoque === 0 ? <Etiqueta tom="perigo">Sem estoque</Etiqueta> : <Etiqueta tom="aviso">{p.estoque} un.</Etiqueta>}
              </li>
            ))}
            {!semEstoque.length && <li className="text-sm text-fraco py-2">Estoque em dia.</li>}
          </ul>
        </Cartao>

        <Cartao>
          <TituloCartao acao={<Link to="/conversas" className="text-[13px] text-fraco hover:text-texto">Conversas</Link>}>Esperando atendente</TituloCartao>
          <ul className="px-5 pb-4">
            {aguardando.slice(0, 5).map((c, i) => (
              <li key={c.id} className={cx('py-2', i > 0 && 'border-t border-borda/60')}>
                <Link to={`/conversas/${c.id}`} className="flex items-center gap-3 text-sm group">
                  <Avatar nome={nomeContato(c.contatoId)} tamanho={28} />
                  <span className="flex-1 truncate group-hover:text-acento-texto">{nomeContato(c.contatoId)}</span>
                  <span className="text-xs text-fraco2 shrink-0">{relativo(c.atualizadaEm)}</span>
                </Link>
              </li>
            ))}
            {!aguardando.length && <li className="text-sm text-fraco py-2">Ninguém esperando agora.</li>}
          </ul>
        </Cartao>

        <Cartao>
          <TituloCartao acao={<Link to="/tarefas" className="text-[13px] text-fraco hover:text-texto">Tarefas</Link>}>Para hoje</TituloCartao>
          <ul className="px-5 pb-4">
            {minhasTarefas.slice(0, 5).map((t, i) => (
              <li key={t.id} className={cx('flex items-center justify-between gap-3 py-2.5 text-sm', i > 0 && 'border-t border-borda/60')}>
                <span className="truncate">{t.titulo}</span>
                {t.vence < hoje() ? <Etiqueta tom="perigo">Atrasada</Etiqueta> : <Etiqueta tom="aviso">Hoje</Etiqueta>}
              </li>
            ))}
            {!minhasTarefas.length && <li className="text-sm text-fraco py-2">Nada pendente para hoje.</li>}
          </ul>
        </Cartao>
      </div>

      <Cartao className="mt-4">
        <TituloCartao>De onde vieram os novos contatos</TituloCartao>
        <div className="px-5 pb-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {d.origens.map(([o, q]) => (
            <div key={o}>
              <p className="font-display text-3xl tnum">{q}</p>
              <p className="text-[13px] text-fraco mt-1">{o}</p>
              <div className="mt-2 h-1 rounded-full bg-suave">
                <div className="h-full rounded-full bg-grafico" style={{ width: `${(q / maxOrigem) * 100}%` }} />
              </div>
            </div>
          ))}
          {!d.origens.length && <p className="text-sm text-fraco">Nenhum contato novo no período.</p>}
        </div>
      </Cartao>
    </div>
  )
}

function Kpi({ titulo, valor, delta, rodape }: { titulo: string; valor: React.ReactNode; delta?: number | null; rodape?: string }) {
  return (
    <Cartao className="p-5 flex flex-col justify-between min-h-[160px]">
      <h2 className="text-sm text-fraco">{titulo}</h2>
      <div className="@container">
        <p className="font-display text-[clamp(22px,14.5cqw,38px)] leading-none tracking-[-0.03em] whitespace-nowrap">{valor}</p>
        <div className="mt-2">{rodape ? <span className="text-xs text-fraco2">{rodape}</span> : <Delta v={delta ?? null} />}</div>
      </div>
    </Cartao>
  )
}
