import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, PackagePlus, Upload } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import { useFiltro } from '../lib/filtro'
import { Exportar, type DocExportar } from '../components/Exportar'
import type { Movimento, Produto } from '../lib/types'
import { Botao, Busca, Cabecalho, Campo, Cartao, Dinheiro, Entrada, Etiqueta, Gaveta, Pilulas, Selecao, Tabela, Vazio, useAvisos } from '../components/ui'
import { dataHora, dinheiro, pct } from '../lib/format'

function situacaoEstoque(p: Produto) {
  if (p.tipo === 'servico') return <Etiqueta>Serviço</Etiqueta>
  if (p.estoque <= 0) return <Etiqueta tom="perigo">Sem estoque</Etiqueta>
  if (p.estoque <= p.estoqueMinimo) return <Etiqueta tom="aviso">Baixo</Etiqueta>
  return <Etiqueta tom="positivo">Em estoque</Etiqueta>
}

export function Produtos() {
  const { pode, sessao } = useAuth()
  const { tentar, confirmar } = useAvisos()
  const produtos = useTabela('produtos')
  const movimentos = useTabela('movimentos')
  const usuarios = useTabela('usuarios')
  const [cfg] = useTabela('configs')
  const [aba, setAba] = useState<'catalogo' | 'movimentos'>('catalogo')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [filtro, setFiltro] = useState<'todos' | 'baixo' | 'zerado' | 'inativos'>('todos')
  const [form, setForm] = useState<{ p: Produto | null } | null>(null)
  const [ajuste, setAjuste] = useState<Produto | null>(null)

  const nav = useNavigate()
  const { pega, muda } = useFiltro()
  const repor = pega('repor')
  useEffect(() => {
    const p = produtos.find((x) => x.id === repor)
    if (!p) return
    if (pode('criar', 'movimentos')) setAjuste(p)
    else setForm({ p })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repor])
  const soltar = () => repor && muda({ repor: null })

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase()
    return produtos
      .filter((p) => (!cat || p.categoria === cat) && (!t || p.nome.toLowerCase().includes(t) || p.sku.toLowerCase().includes(t)))
      .filter((p) => (filtro === 'inativos' ? !p.ativo : filtro === 'baixo' ? p.tipo === 'produto' && p.estoque > 0 && p.estoque <= p.estoqueMinimo : filtro === 'zerado' ? p.tipo === 'produto' && p.estoque <= 0 : true))
      .sort((a, b) => a.nome.localeCompare(b.nome))
  }, [produtos, q, cat, filtro])
  const fisicos = produtos.filter((p) => p.tipo === 'produto' && p.ativo)
  const valorEstoque = fisicos.reduce((s, p) => s + Math.max(0, p.estoque) * p.custo, 0)
  const nomeP = (id: string) => produtos.find((p) => p.id === id)?.nome ?? 'Produto apagado'

  const apagar = async (p: Produto) => {
    if (await confirmar('Apagar produto?', `"${p.nome}" sai do catálogo. Vendas antigas continuam no histórico. Para só esconder, marque como inativo.`)) {
      if (tentar(() => db.apagar('produtos', sessao!, p.id), 'Produto apagado')) setForm(null)
    }
  }

  const exportar = (): DocExportar => ({
    titulo: 'Produtos e estoque',
    sub: [{ todos: 'Todo o catálogo', baixo: 'Estoque baixo', zerado: 'Sem estoque', inativos: 'Inativos' }[filtro], cat, q && `busca "${q}"`].filter(Boolean).join(', '),
    blocos: [{
      titulo: `${lista.length} itens`,
      colunas: [{ t: 'Produto' }, { t: 'Código' }, { t: 'Categoria' }, { t: 'Preço', dinheiro: true }, { t: 'Custo', dinheiro: true }, { t: 'Margem', num: true }, { t: 'Estoque', num: true }, { t: 'Avisar em', num: true, extra: true }, { t: 'Valor parado', dinheiro: true, extra: true }],
      linhas: lista.map((p) => [p.nome, p.sku, p.categoria, p.preco, p.custo, p.preco ? pct((p.preco - p.custo) / p.preco, 0) : '', p.tipo === 'servico' ? '' : p.estoque, p.tipo === 'servico' ? '' : p.estoqueMinimo, p.tipo === 'servico' ? 0 : Math.max(0, p.estoque) * p.custo]),
    }],
  })

  return (
    <div>
      <Cabecalho
        titulo="Produtos e estoque"
        descricao={
          <>
            {produtos.filter((p) => p.ativo).length} itens ativos. Estoque parado vale <Dinheiro valor={valorEstoque} centavos={false} className="text-texto" /> a preço de custo.
          </>
        }
        acoes={
          <>
            {pode('apagar', 'vendas') && produtos.length > 0 && <Exportar doc={exportar} />}
            {pode('editar', 'configs') && <Botao icone={<Upload className="size-4" />} onClick={() => nav('/importar?tipo=produtos')}>Importar</Botao>}
            {pode('criar', 'produtos') && <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setForm({ p: null })}>Novo produto</Botao>}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Pilulas rotulo="Ver" valor={aba} onChange={setAba} opcoes={[{ v: 'catalogo', t: 'Catálogo' }, { v: 'movimentos', t: 'Entradas e saídas' }]} />
        {aba === 'catalogo' && (
          <>
            <Busca valor={q} onChange={setQ} placeholder="Nome ou código" className="w-full sm:w-56" />
            <Selecao aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value)} className="w-auto rounded-full bg-superficie">
              <option value="">Todas as categorias</option>
              {cfg?.categorias.map((c) => <option key={c}>{c}</option>)}
            </Selecao>
            <Pilulas rotulo="Estoque" valor={filtro} onChange={setFiltro} opcoes={[{ v: 'todos', t: 'Todos' }, { v: 'baixo', t: 'Baixo' }, { v: 'zerado', t: 'Sem estoque' }, { v: 'inativos', t: 'Inativos' }]} />
          </>
        )}
      </div>

      {aba === 'catalogo' ? (
        <Cartao>
          <Tabela
            dados={lista}
            onLinha={(p) => setForm({ p })}
            vazio={<Vazio titulo="Nada por aqui" texto={produtos.length ? 'Nenhum produto com esses filtros.' : 'Cadastre o primeiro ou traga o catálogo de uma planilha.'} acao={!produtos.length && pode('editar', 'configs') ? <Botao variante="primario" onClick={() => nav('/importar?tipo=produtos')}>Importar produtos</Botao> : undefined} />}
            colunas={[
              { t: 'Produto', ordenar: (p) => p.nome, r: (p) => <span className="block min-w-[200px]"><span className="block font-medium">{p.nome}</span><span className="block text-xs text-fraco2">{p.sku} · {p.categoria}</span></span> },
              { t: 'Preço', ordenar: (p) => p.preco, r: (p) => <Dinheiro valor={p.preco} />, cls: 'text-right' },
              { t: 'Custo', ordenar: (p) => p.custo, r: (p) => <span className="text-fraco"><Dinheiro valor={p.custo} /></span>, cls: 'text-right hidden md:table-cell' },
              { t: 'Margem', ordenar: (p) => (p.preco ? (p.preco - p.custo) / p.preco : 0), r: (p) => <span className="tnum text-fraco">{p.preco ? pct((p.preco - p.custo) / p.preco, 0) : '—'}</span>, cls: 'text-right hidden lg:table-cell' },
              { t: 'Estoque', ordenar: (p) => (p.tipo === 'servico' ? 1e9 : p.estoque), r: (p) => <span className="tnum font-medium">{p.tipo === 'servico' ? '—' : p.estoque}</span>, cls: 'text-right' },
              { t: 'Situação', r: (p) => (p.ativo ? situacaoEstoque(p) : <Etiqueta>Inativo</Etiqueta>) },
              {
                t: 'Ação',
                r: (p) =>
                  p.tipo === 'produto' && pode('criar', 'movimentos') ? (
                    <Botao tamanho="sm" variante="fantasma" icone={<PackagePlus className="size-3.5" />} onClick={(e) => { e.stopPropagation(); setAjuste(p) }}>
                      Movimentar
                    </Botao>
                  ) : null,
                cls: 'text-right',
              },
            ]}
          />
        </Cartao>
      ) : (
        <Cartao>
          <Tabela<Movimento>
            dados={[...movimentos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))}
            vazio={<Vazio titulo="Sem movimentos" />}
            colunas={[
              { t: 'Quando', r: (m) => <span className="text-fraco whitespace-nowrap tnum">{dataHora(m.criadoEm)}</span> },
              { t: 'Produto', r: (m) => nomeP(m.produtoId) },
              { t: 'Tipo', r: (m) => <Etiqueta tom={m.tipo === 'entrada' ? 'positivo' : m.tipo === 'saida' ? 'aviso' : 'neutro'}>{m.tipo === 'entrada' ? 'Entrada' : m.tipo === 'saida' ? 'Saída' : 'Ajuste'}</Etiqueta> },
              { t: 'Qtd.', r: (m) => <span className="tnum font-medium">{m.tipo === 'saida' ? '−' : '+'}{m.quantidade}</span>, cls: 'text-right' },
              { t: 'Motivo', r: (m) => <span className="text-fraco">{m.motivo}</span>, cls: 'hidden md:table-cell' },
              { t: 'Por', r: (m) => <span className="text-fraco">{usuarios.find((u) => u.id === m.usuarioId)?.nome ?? '—'}</span>, cls: 'hidden lg:table-cell' },
            ]}
          />
        </Cartao>
      )}

      <FormProduto aberto={!!form} produto={form?.p ?? null} categorias={cfg?.categorias ?? []} onFechar={() => { setForm(null); soltar() }} onApagar={apagar} />
      <AjusteEstoque produto={ajuste} onFechar={() => { setAjuste(null); soltar() }} />
    </div>
  )
}

type FP = Omit<Produto, 'id' | 'criadoEm' | 'empresaId'>
function FormProduto({ aberto, produto, categorias, onFechar, onApagar }: { aberto: boolean; produto: Produto | null; categorias: string[]; onFechar: () => void; onApagar: (p: Produto) => void }) {
  const { sessao, pode } = useAuth()
  const { tentar } = useAvisos()
  const base = (): FP => ({ nome: '', sku: '', categoria: categorias[0] ?? '', tipo: 'produto', preco: 0, custo: 0, estoque: 0, estoqueMinimo: 0, ativo: true })
  const [f, setF] = useState<FP>(base)
  const [erro, setErro] = useState<Record<string, string>>({})
  useEffect(() => {
    if (aberto) {
      setF(produto ? { ...produto } : base())
      setErro({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, produto])
  const set = <K extends keyof FP>(k: K, v: FP[K]) => setF((x) => ({ ...x, [k]: v }))
  const bloqueado = produto ? !pode('editar', 'produtos', produto) : !pode('criar', 'produtos')

  const salvar = () => {
    const e: Record<string, string> = {}
    if (!f.nome.trim()) e.nome = 'Informe o nome.'
    if (f.preco < 0) e.preco = 'Preço inválido.'
    setErro(e)
    if (Object.keys(e).length) return
    const dados = { ...f, estoque: f.tipo === 'servico' ? 0 : f.estoque }
    if (tentar(() => (produto ? db.editar('produtos', sessao!, produto.id, { ...dados, estoque: produto.estoque }) : db.criar('produtos', sessao!, { ...dados, empresaId: sessao!.empresaId! })), produto ? 'Produto salvo' : 'Produto criado')) onFechar()
  }

  return (
    <Gaveta
      aberta={aberto}
      titulo={produto ? 'Produto' : 'Novo produto'}
      onFechar={onFechar}
      rodape={
        <>
          {produto && pode('apagar', 'produtos', produto) && <Botao variante="fantasma" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={() => onApagar(produto)}>Apagar</Botao>}
          <Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={bloqueado}>{produto ? 'Salvar produto' : 'Criar produto'}</Botao>
        </>
      }
    >
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        {bloqueado && <p className="text-sm text-acento-texto">Só dono e gerente podem mudar o catálogo.</p>}
        <Pilulas rotulo="Tipo" valor={f.tipo} onChange={(v) => set('tipo', v)} opcoes={[{ v: 'produto', t: 'Produto' }, { v: 'servico', t: 'Serviço' }]} />
        <Campo rotulo="Nome" erro={erro.nome}>{(id) => <Entrada id={id} value={f.nome} onChange={(e) => set('nome', e.target.value)} />}</Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Código (SKU)">{(id) => <Entrada id={id} value={f.sku} onChange={(e) => set('sku', e.target.value)} />}</Campo>
          <Campo rotulo="Categoria">
            {(id) => (
              <Selecao id={id} value={f.categoria} onChange={(e) => set('categoria', e.target.value)}>
                {categorias.map((c) => <option key={c}>{c}</option>)}
              </Selecao>
            )}
          </Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Preço de venda (R$)" erro={erro.preco}>{(id) => <Entrada id={id} type="number" min={0} step="0.01" value={f.preco} onChange={(e) => set('preco', Number(e.target.value))} />}</Campo>
          <Campo rotulo="Custo (R$)" dica={f.preco ? `Margem de ${pct((f.preco - f.custo) / f.preco, 0)} (${dinheiro(f.preco - f.custo)})` : undefined}>
            {(id) => <Entrada id={id} type="number" min={0} step="0.01" value={f.custo} onChange={(e) => set('custo', Number(e.target.value))} />}
          </Campo>
        </div>
        {f.tipo === 'produto' && (
          <div className="grid grid-cols-2 gap-4">
            <Campo rotulo="Estoque atual" dica={produto ? 'Para mudar, use Movimentar na lista.' : undefined}>
              {(id) => <Entrada id={id} type="number" value={f.estoque} disabled={!!produto} onChange={(e) => set('estoque', Number(e.target.value))} />}
            </Campo>
            <Campo rotulo="Avisar quando chegar a">{(id) => <Entrada id={id} type="number" min={0} value={f.estoqueMinimo} onChange={(e) => set('estoqueMinimo', Number(e.target.value))} />}</Campo>
          </div>
        )}
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-acento" checked={f.ativo} onChange={(e) => set('ativo', e.target.checked)} />
          Ativo (aparece para vender e para o chatbot)
        </label>
      </fieldset>
    </Gaveta>
  )
}

function AjusteEstoque({ produto, onFechar }: { produto: Produto | null; onFechar: () => void }) {
  const { sessao } = useAuth()
  const { tentar } = useAvisos()
  const [tipo, setTipo] = useState<Movimento['tipo']>('entrada')
  const [qtd, setQtd] = useState(1)
  const [motivo, setMotivo] = useState('')
  useEffect(() => {
    setTipo('entrada')
    setQtd(1)
    setMotivo('')
  }, [produto])
  if (!produto) return null
  const novo = tipo === 'entrada' ? produto.estoque + qtd : tipo === 'saida' ? produto.estoque - qtd : qtd
  const salvar = () => {
    if (qtd < 0 || (tipo !== 'ajuste' && qtd === 0)) return
    const ok = tentar(() => {
      db.criar('movimentos', sessao!, { empresaId: sessao!.empresaId!, produtoId: produto.id, tipo, quantidade: tipo === 'ajuste' ? Math.abs(novo - produto.estoque) : qtd, motivo: motivo || (tipo === 'entrada' ? 'Compra de fornecedor' : tipo === 'saida' ? 'Saída manual' : 'Contagem de estoque'), usuarioId: sessao!.usuarioId })
      db.editar('produtos', sessao!, produto.id, { estoque: novo }, { silencioso: true })
    }, 'Estoque atualizado')
    if (ok) onFechar()
  }
  return (
    <Gaveta aberta titulo={`Movimentar: ${produto.nome}`} onFechar={onFechar} largura={440} rodape={<><Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>Salvar movimento</Botao></>}>
      <div className="flex flex-col gap-4">
        <Pilulas rotulo="Tipo de movimento" valor={tipo} onChange={setTipo} opcoes={[{ v: 'entrada', t: 'Entrada' }, { v: 'saida', t: 'Saída' }, { v: 'ajuste', t: 'Contagem' }]} />
        <Campo rotulo={tipo === 'ajuste' ? 'Quantidade contada' : 'Quantidade'}>{(id) => <Entrada id={id} type="number" min={0} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} />}</Campo>
        <Campo rotulo="Motivo">{(id) => <Entrada id={id} placeholder="Ex.: nota fiscal 1234" value={motivo} onChange={(e) => setMotivo(e.target.value)} />}</Campo>
        <div className="rounded-cx bg-fundo border border-borda p-4 flex justify-between text-sm">
          <span className="text-fraco">Estoque passa de {produto.estoque} para</span>
          <span className="font-display text-2xl">{novo}</span>
        </div>
      </div>
    </Gaveta>
  )
}
