import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, FileDown, Undo2, Upload } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db, novoId } from '../lib/db'
import { numero } from '../lib/format'
import { CAMPOS, adivinhar, colunaSensivel, preparar, type TipoImportacao } from '../lib/io/importar'
import { arrumar, criarXlsx, lerArquivo, lerCsv } from '../lib/io/planilha'
import { salvarArquivo } from '../lib/io/arquivo'
import { Botao, Cabecalho, Cartao, Etiqueta, Pilulas, Selecao, TituloCartao, cx, useAvisos } from '../components/ui'
import { Rolo } from '../components/movimento'

const TIPOS: Record<TipoImportacao, { t: string; um: string; varios: string; ver: string; prox?: TipoImportacao }> = {
  contatos: { t: 'Contatos', um: 'contato', varios: 'contatos', ver: '/contatos', prox: 'vendas' },
  produtos: { t: 'Produtos', um: 'produto', varios: 'produtos', ver: '/produtos', prox: 'contatos' },
  vendas: { t: 'Vendas', um: 'venda', varios: 'vendas', ver: '/vendas?periodo=tudo', prox: 'negocios' },
  negocios: { t: 'Negócios do funil', um: 'negócio', varios: 'negócios', ver: '/funil' },
}
const MAX = 5000

interface Arquivo {
  nome: string
  cab: string[]
  linhas: string[][]
}

/** Traz clientes, produtos, vendas e negócios de uma planilha, em três passos: arquivo, conferência e pronto. */
export function Importar() {
  const { sessao, pode } = useAuth()
  const { tentar } = useAvisos()
  const [params, setParams] = useSearchParams()
  const pedido = params.get('tipo') as TipoImportacao | null
  const tipo: TipoImportacao = pedido && pedido in TIPOS ? pedido : 'contatos'
  const contatos = useTabela('contatos'), produtos = useTabela('produtos'), vendas = useTabela('vendas'), negocios = useTabela('negocios'), usuarios = useTabela('usuarios')
  const [funil] = useTabela('funis')
  const [config] = useTabela('configs')
  const [arq, setArq] = useState<Arquivo | null>(null)
  const [mapa, setMapa] = useState<Record<string, number>>({})
  const [repetidos, setRepetidos] = useState<'atualizar' | 'pular'>('atualizar')
  const [ver, setVer] = useState<'novo' | 'repetido' | 'erro'>('novo')
  const [erro, setErro] = useState('')
  const [lendo, setLendo] = useState(false)
  const [sobre, setSobre] = useState(false)
  const [pronto, setPronto] = useState<{ tipo: TipoImportacao; criados: number; atualizados: number; extras: string; desfazer: () => void } | null>(null)
  const campo = useRef<HTMLInputElement>(null)
  const T = TIPOS[tipo]
  const permitido = pode('criar', tipo) && pode('editar', 'configs')

  const trocar = (t: TipoImportacao) => {
    setArq(null)
    setPronto(null)
    setErro('')
    setParams({ tipo: t }, { replace: true })
  }
  const receber = (nome: string, todas: string[][]) => {
    if (todas.length < 2) return setErro('Não achei dados nesse arquivo. Ele precisa ter uma linha com os nomes das colunas e, abaixo, uma linha para cada cadastro.')
    if (todas.length - 1 > MAX) return setErro(`Esse arquivo tem ${numero(todas.length - 1)} linhas. Nesta versão cabem ${numero(MAX)} por vez: divida em partes.`)
    const cab = todas[0].map((c, i) => c || `Coluna ${i + 1}`)
    setErro('')
    setPronto(null)
    setMapa(adivinhar(tipo, cab))
    setVer('novo')
    setArq({ nome, cab, linhas: todas.slice(1) })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const abrir = async (f: File | undefined) => {
    if (!f) return
    setLendo(true)
    try {
      receber(f.name, await lerArquivo(f))
    } catch (e) {
      const m = e instanceof Error ? e.message : ''
      setErro(m.includes('Excel') || m.includes('PDF') ? m : 'Não consegui ler esse arquivo. Use uma planilha .xlsx, .csv ou a agenda do celular em .vcf.')
    }
    setLendo(false)
    if (campo.current) campo.current.value = ''
  }

  // colar direto do Excel ou do Google Planilhas, em qualquer lugar da tela
  const colar = useRef<(e: ClipboardEvent) => void>(() => {})
  colar.current = (e) => {
    if (arq || (e.target as Element).closest?.('input, textarea')) return
    const f = e.clipboardData?.files[0], t = e.clipboardData?.getData('text/plain') ?? ''
    if (f) void abrir(f)
    else if (t.trim()) receber('Dados colados', arrumar(lerCsv(t)))
  }
  useEffect(() => {
    const f = (e: ClipboardEvent) => colar.current(e)
    document.addEventListener('paste', f)
    return () => document.removeEventListener('paste', f)
  }, [])

  const prep = useMemo(
    () => (arq ? preparar(tipo, arq.linhas, mapa, { contatos, produtos, vendas, negocios, usuarios, funil, config, novoId }, repetidos) : null),
    // Só refaz quando a pessoa muda algo nesta tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [arq, mapa, repetidos, tipo],
  )
  if (!permitido) return <Navigate to="/" replace />

  const conta = (e: 'novo' | 'repetido' | 'erro') => prep?.linhas.filter((l) => l.estado === e).length ?? 0
  const criar = prep?.lote.criar[tipo].length ?? 0
  const atualizar = tipo === 'contatos' || tipo === 'produtos' ? (prep?.lote.editar[tipo].length ?? 0) : 0
  const nome = (n: number, t = T) => `${numero(n)} ${n === 1 ? t.um : t.varios}`
  const extras = prep ? [prep.extras.contatos && nome(prep.extras.contatos, TIPOS.contatos), prep.extras.produtos && nome(prep.extras.produtos, TIPOS.produtos)].filter(Boolean).join(' e ') : ''
  const falta = CAMPOS[tipo].filter((c) => c.obrigatorio && mapa[c.id] < 0 && !(tipo === 'contatos' && mapa.telefone >= 0) && !(tipo === 'negocios' && mapa.cliente >= 0))

  const importar = () => {
    let desfazer = () => {}
    const ok = tentar(() => (desfazer = db.importar(sessao!, prep!.lote, `${nome(criar + atualizar)} de ${arq!.nome}`)), 'Importação concluída')
    if (!ok) return
    setPronto({ tipo, criados: criar, atualizados: atualizar, extras, desfazer })
    setArq(null)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }
  const modelo = () => {
    const cs = CAMPOS[tipo]
    salvarArquivo(criarXlsx([{ nome: T.t, cab: cs.map((c) => c.t), linhas: [0, 1].map((i) => cs.map((c) => c.exemplo[i])) }]), `modelo-${tipo}.xlsx`)
  }
  const mostradas = prep?.linhas.filter((l) => l.estado === ver) ?? []

  return (
    <div>
      <Cabecalho
        titulo="Importar"
        descricao={arq ? `${arq.nome}, ${numero(arq.linhas.length)} linhas. Confira antes de gravar.` : 'Traga o que você já tem em outro sistema ou planilha, sem digitar de novo.'}
        acoes={arq ? <Botao icone={<ArrowLeft className="size-4" />} onClick={() => setArq(null)}>Trocar arquivo</Botao> : <Pilulas<TipoImportacao> rotulo="O que importar" valor={tipo} onChange={trocar} opcoes={(Object.keys(TIPOS) as TipoImportacao[]).map((v) => ({ v, t: TIPOS[v].t }))} />}
      />

      {pronto && !arq && (
        <Cartao className="mb-4 p-6 flex flex-wrap items-center gap-x-6 gap-y-4 risca">
          <span className="grid size-12 place-items-center rounded-2xl bg-acento text-sobre-acento"><Check className="size-6" /></span>
          <div className="flex-1 min-w-[220px]">
            <p className="text-lg font-semibold tracking-[-0.01em]">{nome(pronto.criados, TIPOS[pronto.tipo])} no sistema</p>
            <p className="text-sm text-fraco">
              {[pronto.atualizados > 0 && `${numero(pronto.atualizados)} já existiam e foram atualizados`, pronto.extras && `Entrou junto: ${pronto.extras}`].filter(Boolean).join('. ') || 'Tudo gravado e registrado no histórico.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Botao variante="fantasma" icone={<Undo2 className="size-4" />} onClick={() => tentar(pronto.desfazer, 'Importação desfeita') && setPronto(null)}>Desfazer</Botao>
            {TIPOS[pronto.tipo].prox && <Botao onClick={() => trocar(TIPOS[pronto.tipo].prox!)}>Importar {TIPOS[TIPOS[pronto.tipo].prox!].varios}</Botao>}
            <Link to={TIPOS[pronto.tipo].ver} className="botao botao-primario inline-flex items-center gap-2 h-10 rounded-full bg-acento text-sobre-acento px-4 text-sm font-medium hover:bg-acento-hover">Ver {TIPOS[pronto.tipo].varios} <ArrowRight className="size-4" /></Link>
          </div>
        </Cartao>
      )}

      {!arq ? (
        <div className="cascata grid gap-4 lg:grid-cols-[1.7fr_1fr]">
          <Cartao
            className={cx('p-3 transition-colors', sobre && '!border-acento')}
            onDragOver={(e) => {
              e.preventDefault()
              setSobre(true)
            }}
            onDragLeave={() => setSobre(false)}
            onDrop={(e) => {
              e.preventDefault()
              setSobre(false)
              void abrir(e.dataTransfer.files[0])
            }}
          >
            <div className={cx('rounded-cx border border-dashed min-h-[340px] flex flex-col items-center justify-center text-center gap-2 p-6 transition-colors', sobre ? 'border-acento bg-acento-suave' : 'border-borda')}>
              <span className="grid size-16 place-items-center rounded-2xl bg-acento-suave text-acento-texto mb-3"><Upload className="size-7" /></span>
              <p className="text-xl font-semibold tracking-[-0.02em]">{lendo ? 'Lendo o arquivo' : `Solte aqui a planilha de ${T.varios}`}</p>
              <p className="text-sm text-fraco max-w-sm">Excel (.xlsx), CSV{tipo === 'contatos' && ' ou a agenda do celular (.vcf)'}. Também dá para copiar as linhas na planilha e colar aqui com Ctrl+V.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                <Botao variante="primario" disabled={lendo} onClick={() => campo.current?.click()}>Escolher arquivo</Botao>
                <Botao icone={<FileDown className="size-4" />} onClick={modelo}>Baixar modelo</Botao>
              </div>
              <input ref={campo} type="file" accept=".xlsx,.csv,.txt,.tsv,.vcf,.xls" className="sr-only" aria-label={`Arquivo com ${T.varios}`} onChange={(e) => void abrir(e.target.files?.[0])} />
              {erro && <p role="alert" className="text-sm text-perigo-texto max-w-md mt-4">{erro}</p>}
            </div>
          </Cartao>
          <Cartao>
            <TituloCartao>Como pegar a planilha</TituloCartao>
            <dl className="px-5 pb-5 text-sm flex flex-col gap-4">
              <div><dt className="font-medium">De outro sistema</dt><dd className="text-fraco mt-0.5">Procure "Exportar" ou "Relatórios" e escolha Excel ou CSV.</dd></div>
              <div><dt className="font-medium">Do Google Planilhas</dt><dd className="text-fraco mt-0.5">Arquivo, Fazer download, Microsoft Excel.</dd></div>
              <div><dt className="font-medium">Do caderno</dt><dd className="text-fraco mt-0.5">Baixe o modelo, preencha uma linha para cada {T.um} e solte aqui.</dd></div>
              <div><dt className="font-medium">Os nomes das colunas são outros?</dt><dd className="text-fraco mt-0.5">Tudo bem. O sistema reconhece os mais comuns e você confere no próximo passo.</dd></div>
            </dl>
          </Cartao>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr] items-start">
          <Cartao>
            <TituloCartao>Qual coluna é qual</TituloCartao>
            <ul className="px-5 pb-4">
              {CAMPOS[tipo].map((c) => {
                const i = mapa[c.id] ?? -1
                return (
                  <li key={c.id} className="grid grid-cols-[1fr_1.25fr] items-center gap-3 py-1.5">
                    <label htmlFor={`m-${c.id}`} className="min-w-0 text-sm">
                      <span className={i < 0 ? 'text-fraco' : ''}>{c.t}</span>
                      <span className="block truncate text-xs text-fraco2">{i >= 0 ? arq.linhas.find((l) => l[i])?.[i] || 'coluna vazia' : c.obrigatorio ? 'obrigatório' : ' '}</span>
                    </label>
                    <Selecao id={`m-${c.id}`} value={i} onChange={(e) => setMapa({ ...mapa, [c.id]: Number(e.target.value) })}>
                      <option value={-1}>Não importar</option>
                      {arq.cab.map((t, k) => (colunaSensivel(t) ? null : <option key={k} value={k}>{t}</option>))}
                    </Selecao>
                  </li>
                )
              })}
            </ul>
            {arq.cab.some(colunaSensivel) && <p className="px-5 pb-5 text-xs text-fraco">Ficam de fora por segurança: {arq.cab.filter(colunaSensivel).join(', ')}.</p>}
          </Cartao>

          <Cartao>
            <div role="radiogroup" aria-label="Resultado da conferência" className="grid grid-cols-3 gap-2 p-3">
              {([['novo', 'Prontos'], ['repetido', 'Repetidos'], ['erro', 'Com erro']] as const).map(([e, t]) => (
                <button key={e} role="radio" aria-checked={ver === e} onClick={() => setVer(e)} className={cx('kpi rounded-2xl p-4 text-left border', ver === e ? 'bg-acento-suave border-acento/60' : 'bg-elevado border-transparent')}>
                  <span className="block text-[13px] text-fraco">{t}</span>
                  <span className={cx('block font-display text-3xl mt-1', e === 'erro' && conta(e) > 0 && 'text-perigo-texto')}><Rolo texto={numero(conta(e))} /></span>
                </button>
              ))}
            </div>
            {conta('repetido') > 0 && ver === 'repetido' && (tipo === 'contatos' || tipo === 'produtos') && (
              <div className="px-5 py-2 flex flex-wrap items-center gap-3 text-sm text-fraco">
                O que fazer com os repetidos?
                <Pilulas rotulo="Repetidos" valor={repetidos} onChange={setRepetidos} opcoes={[{ v: 'atualizar', t: 'Atualizar' }, { v: 'pular', t: 'Deixar como está' }]} />
              </div>
            )}
            <ul className="px-5 py-2 max-h-[420px] overflow-y-auto">
              {mostradas.slice(0, 100).map((l, i) => (
                <li key={l.n} className={cx('flex items-center gap-4 py-2.5 text-sm', i > 0 && 'border-t border-borda/60')}>
                  <span className="w-10 shrink-0 text-xs text-fraco2 tnum">{l.n}</span>
                  <span className="flex-1 min-w-0 truncate">{l.rotulo}</span>
                  {l.aviso && <span className={cx('text-xs text-right max-w-[55%]', l.estado === 'erro' ? 'text-perigo-texto' : 'text-fraco')}>{l.aviso}</span>}
                </li>
              ))}
              {mostradas.length > 100 && <li className="py-3 text-xs text-fraco2">e mais {numero(mostradas.length - 100)}</li>}
              {!mostradas.length && <li className="py-6 text-sm text-fraco">{ver === 'erro' ? 'Nenhum erro.' : ver === 'repetido' ? 'Nenhum repetido.' : 'Nenhuma linha nova.'}</li>}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-t border-borda">
              <p className="text-sm text-fraco flex-1 min-w-[200px]">
                {falta.length > 0 ? <span className="text-perigo-texto">Escolha a coluna de {falta.map((f) => f.t).join(' e ')}.</span> : extras ? <>Vão nascer junto: <span className="text-texto">{extras}</span>.</> : conta('erro') > 0 ? 'As linhas com erro ficam de fora. Corrija na planilha e importe de novo: o que já entrou não duplica.' : tipo === 'vendas' ? 'O estoque atual não muda com vendas antigas.' : 'Depois de gravar ainda dá para desfazer.'}
              </p>
              <Botao variante="primario" disabled={falta.length > 0 || criar + atualizar === 0} onClick={importar}>
                Importar {nome(criar + atualizar)}
              </Botao>
            </div>
          </Cartao>
        </div>
      )}
      {!arq && tipo === 'vendas' && !produtos.length && !pronto && <p className="mt-4 text-sm text-fraco flex items-center gap-2"><Etiqueta tom="acento">Dica</Etiqueta> Se importar os produtos antes, as vendas já saem com o custo e o lucro certos.</p>}
    </div>
  )
}
