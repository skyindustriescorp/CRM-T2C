import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { Avatar, Botao, Cabecalho, Cartao, Dinheiro, Etiqueta, Pilulas, TituloCartao, cx } from '../components/ui'
import { Barra, Grafico, type Trecho } from '../components/Grafico'
import { Medidor, Rolo, Rosca, Tendencia } from '../components/movimento'
import { MapaFunil } from '../components/MapaFunil'
import { calcPA, compact, decimal, dinheiro, dinheiro0, hoje, numero, pct, pecasVenda, relativo, totalVenda } from '../lib/format'

type Periodo = '7' | '30' | '90' | '180'
type Medida = 'fat' | 'qtd' | 'pecas'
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
  const [medida, setMedida] = useState<Medida>('fat')
  const [comparar, setComparar] = useState(false)
  const [trecho, setTrecho] = useState<Trecho>(null)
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
    const entre = <T extends { criadoEm: string }>(l: T[], de: number, ate: number) => l.filter((x) => {
      const t = new Date(x.criadoEm).getTime()
      return t > de && t <= ate
    })
    const medir = { fat: soma, qtd: (l: typeof vendas) => l.length, pecas: (l: typeof vendas) => l.reduce((s, v) => s + pecasVenda(v), 0) }[medida]
    const curta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
    const serie = Array.from({ length: baldes }, (_, i) => {
      const fim = agora - (baldes - 1 - i) * passo * DIA
      const comeco = fim - passo * DIA
      return { rotulo: curta(fim), valor: medir(entre(noPer, comeco, fim)), antes: medir(entre(ant, comeco - n * DIA, fim - n * DIA)) }
    })

    // tendência de cada número, em 10 fatias (7 no período de 7 dias); fatia sem venda repete a anterior
    const fatias = Math.min(10, n)
    const tam = (n / fatias) * DIA
    const linha = (f: (l: typeof vendas) => number | null) => {
      let ult = 0
      return Array.from({ length: fatias }, (_, i) => (ult = f(entre(noPer, ini + i * tam, ini + (i + 1) * tam)) ?? ult))
    }
    const meusContatos = contatos.filter((c) => !soMeu || c.responsavelId === usuario?.id)
    const linhas = {
      qtd: linha((l) => l.length),
      ticket: linha((l) => (l.length ? soma(l) / l.length : null)),
      pa: linha((l) => (l.length ? calcPA(l) : null)),
      pm: linha((l) => (l.length ? soma(l) / Math.max(1, l.reduce((s, v) => s + pecasVenda(v), 0)) : null)),
      novos: Array.from({ length: fatias }, (_, i) => entre(meusContatos, ini + i * tam, ini + (i + 1) * tam).length),
    }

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

    return { fat, fatAnt, serie, linhas, semanal, tot: medir(noPer), totAnt: medir(ant), qtd: noPer.length, qtdAnt: ant.length, ticket: noPer.length ? fat / noPer.length : 0, ticketAnt: ant.length ? fatAnt / ant.length : 0, pa: calcPA(noPer), paAnt: calcPA(ant), pm: pecas ? fat / pecas : 0, pmAnt: pecasAnt ? fatAnt / pecasAnt : 0, pecas, novos, novosAnt, ganhos, perdidos, ranking, top, origens }
  }, [per, vendas, contatos, negocios, funis, usuarios, produtos, soMeu, usuario, medida])

  const funil = funis[0]
  const etapas = useMemo(
    () =>
      (funil?.etapas ?? []).map((e) => {
        const l = negocios.filter((n) => n.funilId === funil.id && n.etapaId === e.id && (!soMeu || n.responsavelId === usuario?.id))
        return { id: e.id, nome: e.nome, tipo: e.tipo, qtd: l.length, valor: l.reduce((s, n) => s + n.valor, 0) }
      }),
    [funil, negocios, soMeu, usuario],
  )
  const semEstoque = produtos.filter((p) => p.tipo === 'produto' && p.ativo && p.estoque <= p.estoqueMinimo).sort((a, b) => a.estoque - b.estoque)
  const aguardando = conversas.filter((c) => c.status === 'aguardando')
  const minhasTarefas = tarefas.filter((t) => !t.feita && t.vence <= hoje() && (!soMeu || t.responsavelId === usuario?.id)).sort((a, b) => a.vence.localeCompare(b.vence))
  const nomeContato = (id: string | null) => contatos.find((c) => c.id === id)?.nome ?? 'Sem contato'
  const fmt = medida === 'fat' ? dinheiro : numero
  const de = trecho ? Math.min(...trecho) : 0
  const ate = trecho ? Math.max(...trecho) : 0
  const parte = trecho ? d.serie.slice(de, ate + 1) : []
  const mostrado = trecho ? parte.reduce((s, x) => s + x.valor, 0) : d.tot
  const varTotal = variacao(d.tot, d.totAnt)
  const trocarPeriodo = (p: Periodo) => {
    setTrecho(null)
    setPer(p)
  }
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
              onChange={trocarPeriodo}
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 flex flex-col gap-4 min-w-0">
          {etapas.length > 0 && <MapaFunil etapas={etapas} />}
          <Cartao className="flex-1 p-5 sm:p-6 flex flex-col min-h-[400px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Pilulas<Medida> rotulo="O que ver no gráfico" valor={medida} onChange={setMedida} opcoes={[{ v: 'fat', t: 'Faturamento' }, { v: 'qtd', t: 'Vendas' }, { v: 'pecas', t: 'Peças' }]} />
            <label className={cx('flex items-center gap-2 text-[13px] text-fraco', d.totAnt > 0 ? 'hover:text-texto cursor-pointer' : 'opacity-50')} title={d.totAnt > 0 ? undefined : 'Não há vendas no período anterior'}>
              <input type="checkbox" checked={comparar && d.totAnt > 0} disabled={!d.totAnt} onChange={(e) => setComparar(e.target.checked)} /> Comparar com antes
            </label>
          </div>
          <div className="@container mt-5">
            <p className="font-display whitespace-nowrap text-[clamp(34px,8.6cqw,58px)] leading-none">
              {medida === 'fat' ? <Dinheiro valor={mostrado} anima rapido={!!trecho} /> : <Rolo texto={numero(mostrado)} rapido={!!trecho} />}
            </p>
            <p className="mt-2 text-[13px] flex items-center gap-2 min-h-6">
              {trecho ? (
                <span className="tnum text-fraco">
                  {de === ate ? (d.semanal ? `Semana até ${parte[0].rotulo}` : parte[0].rotulo) : `${parte[0].rotulo} a ${parte[parte.length - 1].rotulo}, média de ${fmt(medida === 'fat' ? mostrado / parte.length : Math.round(mostrado / parte.length))} por ${d.semanal ? 'semana' : 'dia'}`}
                  {comparar && d.totAnt > 0 && ` · antes: ${fmt(parte.reduce((s, x) => s + x.antes, 0))}`}
                </span>
              ) : varTotal == null ? (
                'Sem período anterior para comparar'
              ) : (
                <>
                  <span className={cx('inline-flex items-center gap-0.5 rounded-full px-2 h-6 tnum', varTotal >= 0 ? 'bg-positivo-suave text-positivo-texto' : 'bg-perigo-suave text-perigo-texto')}>
                    {varTotal >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                    {pct(Math.abs(varTotal))}
                  </span>
                  <span className="text-fraco">contra os {per} dias anteriores ({medida === 'fat' ? dinheiro0(d.totAnt) : numero(d.totAnt)})</span>
                </>
              )}
            </p>
          </div>
          <div className="flex-1 min-h-[190px] mt-5">
            <Grafico key={per} dados={d.serie} trecho={trecho} onTrecho={setTrecho} formato={fmt} comparar={comparar && d.totAnt > 0} rotulo={`Gráfico dos últimos ${per} dias. Arraste para somar um trecho.`} />
          </div>
          </Cartao>
        </div>

        <div className="xl:col-span-4 flex flex-col gap-4 min-w-0">
          <Cartao className="p-3">
            <h2 className="px-2 pt-2 pb-3 text-[15px] font-semibold tracking-[-0.01em]">Visão geral</h2>
            <div className="cascata grid grid-cols-2 gap-2">
              <Kpi titulo="Vendas fechadas" valor={<Rolo texto={numero(d.qtd)} />} delta={variacao(d.qtd, d.qtdAnt)} linha={d.linhas.qtd} />
              <Kpi titulo="Ticket médio" valor={<Dinheiro valor={d.ticket} anima />} delta={variacao(d.ticket, d.ticketAnt)} linha={d.linhas.ticket} />
              <Kpi titulo="Peças por atendimento (PA)" valor={<Rolo texto={decimal(d.pa, 2)} />} delta={variacao(d.pa, d.paAnt)} linha={d.linhas.pa} />
              <Kpi titulo="Preço médio por peça" valor={<Dinheiro valor={d.pm} anima />} delta={variacao(d.pm, d.pmAnt)} linha={d.linhas.pm} />
              <Kpi titulo="Novos contatos" valor={<Rolo texto={numero(d.novos)} />} delta={variacao(d.novos, d.novosAnt)} linha={d.linhas.novos} />
              <Kpi titulo="Taxa de fechamento" valor={<Rolo texto={pct(conversao, 0)} />} rodape={`${d.ganhos} ${d.ganhos === 1 ? 'ganho' : 'ganhos'} e ${d.perdidos} ${d.perdidos === 1 ? 'perdido' : 'perdidos'} no funil`} extra={<Medidor v={conversao} />} />
            </div>
          </Cartao>
          <Cartao className="flex-1">
          <TituloCartao acao={<Atalho to="/conversas">Conversas</Atalho>}>Esperando atendente</TituloCartao>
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
        </div>
      </div>

      <div className="cascata grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-4">
        <Cartao>
          <TituloCartao acao={<Atalho to="/equipe">{soMeu ? "Ver detalhes" : "Equipe"}</Atalho>}>{soMeu ? 'Sua meta' : 'Ranking de vendas'}</TituloCartao>
          <ol className="px-5 pb-4 flex flex-col">
            {d.ranking.slice(0, 5).map(({ u, valor, meta }, i) => (
              <li key={u.id} className={cx('flex items-center gap-3 py-2.5', i > 0 && 'border-t border-borda/60')}>
                <span className="w-4 text-xs text-fraco2 tnum">{i + 1}</span>
                <Avatar nome={u.nome} />
                <div className="flex-1 min-w-0">
                  <p className={cx('text-sm truncate', u.id === usuario?.id && 'text-acento-texto font-medium')}>{u.nome}</p>
                  {meta > 0 && (
                    <div className="mt-1 h-1 rounded-full bg-suave overflow-hidden" title={`${pct(valor / meta, 0)} da meta do período`}>
                      <Barra v={valor / meta} atraso={i} className="bg-grafico" />
                    </div>
                  )}
                </div>
                <span className="w-[70px] text-right text-sm tnum font-medium">{compact(valor)}</span>
              </li>
            ))}
          </ol>
        </Cartao>
        <Cartao>
          <TituloCartao>De onde vieram os novos contatos</TituloCartao>
          <div className="px-5 pb-5">{d.origens.length ? <Rosca dados={d.origens} rotulo="contatos" /> : <p className="text-sm text-fraco">Nenhum contato novo no período.</p>}</div>
        </Cartao>
        <Cartao className="md:col-span-2 xl:col-span-1">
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
      </div>

      <div className="cascata grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        <Cartao>
          <TituloCartao acao={<Atalho to="/produtos">Estoque</Atalho>}>Repor estoque</TituloCartao>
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
          <TituloCartao acao={<Atalho to="/tarefas">Tarefas</Atalho>}>Para hoje</TituloCartao>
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
    </div>
  )
}

function Atalho({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="atalho text-[13px] text-fraco hover:text-texto transition-colors">
      {children} <ArrowUpRight className="size-3.5" />
    </Link>
  )
}

function Kpi({ titulo, valor, delta, rodape, linha, extra }: { titulo: string; valor: React.ReactNode; delta?: number | null; rodape?: string; linha?: number[]; extra?: React.ReactNode }) {
  return (
    <div className="kpi rounded-2xl bg-elevado p-3.5 flex flex-col gap-2 min-w-0">
      <h3 className="text-[13px] leading-snug text-fraco">{titulo}</h3>
      <div className="@container flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
        <p className="font-display text-[clamp(22px,15cqw,30px)] leading-none whitespace-nowrap">{valor}</p>
        {!rodape && <Delta v={delta ?? null} />}
      </div>
      {linha ? <Tendencia valores={linha} className="h-9 mt-auto mx-1" /> : <div className="mt-auto flex flex-col items-center gap-1">{extra}</div>}
      {rodape && <p className="text-[11px] leading-snug text-fraco text-center">{rodape}</p>}
    </div>
  )
}
