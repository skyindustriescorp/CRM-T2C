import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, Upload, X } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import { PERIODOS, desde, useFiltro } from '../lib/filtro'
import { Exportar, type DocExportar } from '../components/Exportar'
import type { ItemVenda, StatusVenda, Venda } from '../lib/types'
import { Avatar, Botao, BotaoIcone, Busca, Cabecalho, Campo, Cartao, Dinheiro, Entrada, Etiqueta, Filtro, Gaveta, Pilulas, Selecao, Tabela, Vazio, useAvisos, type Tom } from '../components/ui'
import { diaMes, numero, calcPA, data, decimal, dinheiro, hoje, pecasVenda, totalVenda } from '../lib/format'

export const statusVenda: Record<StatusVenda, { t: string; tom: Tom }> = {
  paga: { t: 'Paga', tom: 'positivo' },
  pendente: { t: 'Pendente', tom: 'aviso' },
  cancelada: { t: 'Cancelada', tom: 'perigo' },
}

const CANAIS = ['WhatsApp', 'Loja', 'Instagram', 'Telefone', 'Site']

/** Quanto cada produto mexe no estoque por causa desta venda (negativo = sai). */
function efeitoEstoque(v: Pick<Venda, 'itens' | 'status'> | null) {
  const m = new Map<string, number>()
  if (!v || v.status === 'cancelada') return m
  v.itens.forEach((i) => m.set(i.produtoId, (m.get(i.produtoId) ?? 0) - i.quantidade))
  return m
}
function diferenca(antes: Map<string, number>, depois: Map<string, number>) {
  const d = new Map<string, number>()
  new Set([...antes.keys(), ...depois.keys()]).forEach((k) => d.set(k, (depois.get(k) ?? 0) - (antes.get(k) ?? 0)))
  return d
}

export function Vendas() {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar, confirmar } = useAvisos()
  const vendas = useTabela('vendas')
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const produtos = useTabela('produtos')
  const nav = useNavigate()
  const { pega, muda } = useFiltro()
  const [q, setQ] = useState('')
  const [st, setSt] = useState<'todas' | StatusVenda>('todas')
  const vend = cargo === 'vendedor' ? usuario?.id ?? '' : pega('vendedor')
  const de = pega('de'), ate = pega('ate'), produto = pega('produto'), canal = pega('canal')
  const dias = de ? 'datas' : pega('periodo', '30')
  const novaAberta = pega('nova'), vendaAberta = pega('venda')
  const [aberta, setAberta] = useState<{ v: Venda | null } | null>(null)

  useEffect(() => {
    if (novaAberta) setAberta({ v: null })
    if (vendaAberta) {
      const v = vendas.find((x) => x.id === vendaAberta)
      if (v) setAberta({ v })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [novaAberta, vendaAberta])

  const nomeC = (id: string | null) => contatos.find((c) => c.id === id)?.nome ?? 'Consumidor'
  const nomeU = (id: string | null) => usuarios.find((u) => u.id === id)?.nome ?? '—'
  const lista = useMemo(() => {
    const limite = de || desde(dias)
    const t = q.trim().toLowerCase()
    return vendas
      .filter((v) => (st === 'todas' || v.status === st) && (!vend || v.vendedorId === vend) && v.data >= limite && (!ate || v.data <= ate))
      .filter((v) => (!produto || v.itens.some((i) => i.produtoId === produto)) && (!canal || v.canal === canal))
      .filter((v) => !t || String(v.numero).includes(t) || nomeC(v.contatoId).toLowerCase().includes(t))
      .sort((a, b) => b.data.localeCompare(a.data) || b.numero - a.numero)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vendas, q, st, vend, dias, contatos, de, ate, produto, canal])
  const validas = lista.filter((v) => v.status !== 'cancelada')
  const total = validas.reduce((s, v) => s + totalVenda(v), 0)
  const pendente = lista.filter((v) => v.status === 'pendente').reduce((s, v) => s + totalVenda(v), 0)

  const fechar = () => {
    setAberta(null)
    if (pega('nova') || pega('venda') || pega('contato')) muda({ nova: null, venda: null, contato: null })
  }

  const apagar = async (v: Venda) => {
    if (await confirmar('Apagar venda?', `A venda #${v.numero} será apagada e os produtos voltam para o estoque. Para manter o histórico, prefira marcar como cancelada.`)) {
      if (tentar(() => {
        db.apagar('vendas', sessao!, v.id)
        db.ajustarEstoquePorVenda(sessao!, diferenca(efeitoEstoque(v), new Map()), `Venda #${v.numero} apagada`)
      }, 'Venda apagada')) fechar()
    }
  }

  const exportar = (): DocExportar => ({
    titulo: 'Vendas',
    sub: [
      de ? `${diaMes(de)}${ate && ate !== de ? ` a ${diaMes(ate)}` : ''}` : PERIODOS[dias],
      st !== 'todas' && { paga: 'pagas', pendente: 'pendentes', cancelada: 'canceladas' }[st],
      vend && nomeU(vend),
      produto && produtos.find((p) => p.id === produto)?.nome,
      canal && `canal ${canal}`,
      q && `busca "${q}"`,
    ].filter(Boolean).join(', '),
    blocos: [{
      titulo: `${numero(lista.length)} vendas`,
      nota: lista.length > validas.length ? 'As canceladas aparecem na lista, mas não entram no total.' : undefined,
      resumo: [['Total', dinheiro(total)], ['Ticket médio', dinheiro(validas.length ? total / validas.length : 0)], ['Peças por atendimento', decimal(calcPA(validas), 2)], ['A receber', dinheiro(pendente)]],
      colunas: [{ t: 'Venda' }, { t: 'Data' }, { t: 'Cliente' }, { t: 'Vendedor' }, { t: 'Produtos', extra: true }, { t: 'Peças', num: true }, { t: 'Canal', extra: true }, { t: 'Pagamento' }, { t: 'Situação' }, { t: 'Desconto', dinheiro: true, extra: true }, { t: 'Total', dinheiro: true }],
      linhas: lista.map((v) => [`#${v.numero}`, diaMes(v.data), nomeC(v.contatoId), nomeU(v.vendedorId), v.itens.map((i) => `${i.quantidade}x ${produtos.find((p) => p.id === i.produtoId)?.nome ?? 'Produto apagado'}`).join(', '), pecasVenda(v), v.canal, v.pagamento, statusVenda[v.status].t, v.desconto, totalVenda(v)]),
      total: ['Total', '', '', '', '', validas.reduce((s, v) => s + pecasVenda(v), 0), '', '', '', validas.reduce((s, v) => s + v.desconto, 0), total],
    }],
  })

  return (
    <div>
      <Cabecalho
        titulo="Vendas"
        descricao={
          <>
            {validas.length} vendas somando <Dinheiro valor={total} className="text-texto" />
            {validas.length > 0 && <> · {decimal(calcPA(validas), 1)} peças por atendimento</>}
            {pendente > 0 && <> · {dinheiro(pendente)} ainda a receber</>}
          </>
        }
        acoes={
          <>
            {pode('apagar', 'vendas') && vendas.length > 0 && <Exportar doc={exportar} />}
            {pode('editar', 'configs') && <Botao icone={<Upload className="size-4" />} onClick={() => nav('/importar?tipo=vendas')}>Importar</Botao>}
            {pode('criar', 'vendas') && <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setAberta({ v: null })}>Nova venda</Botao>}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Busca valor={q} onChange={setQ} placeholder="Número ou cliente" className="w-full sm:w-64" />
        <Pilulas rotulo="Situação" valor={st} onChange={setSt} opcoes={[{ v: 'todas', t: 'Todas' }, { v: 'paga', t: 'Pagas' }, { v: 'pendente', t: 'Pendentes' }, { v: 'cancelada', t: 'Canceladas' }]} />
        <Selecao aria-label="Período" value={dias} onChange={(e) => muda({ periodo: e.target.value, de: null, ate: null })} className="w-auto rounded-full bg-superficie">
          {de && <option value="datas">{data(de)}{ate && ate !== de ? ` a ${data(ate)}` : ''}</option>}
          {Object.entries(PERIODOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </Selecao>
        <Selecao aria-label="Vendedor" value={vend} onChange={(e) => muda({ vendedor: e.target.value })} className="w-auto rounded-full bg-superficie">
          <option value="">Todos os vendedores</option>
          {usuarios.filter((u) => cargo !== 'vendedor' || u.id === usuario?.id).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Selecao>
        {produto && <Filtro onTirar={() => muda({ produto: null })}>{produtos.find((p) => p.id === produto)?.nome ?? 'Produto apagado'}</Filtro>}
        {canal && <Filtro onTirar={() => muda({ canal: null })}>{canal}</Filtro>}
      </div>
      <Cartao>
        <Tabela
          dados={lista}
          onLinha={(v) => setAberta({ v })}
          vazio={<Vazio titulo="Nenhuma venda" texto={vendas.length ? 'Nada com esses filtros. Mude o período ou registre uma venda nova.' : 'Registre a primeira ou traga as antigas de uma planilha.'} acao={!vendas.length && pode('editar', 'configs') ? <Botao variante="primario" onClick={() => nav('/importar?tipo=vendas')}>Importar vendas</Botao> : undefined} />}
          colunas={[
            { t: 'Venda', ordenar: (v) => v.numero, r: (v) => <span className="tnum font-medium">#{v.numero}</span> },
            { t: 'Data', ordenar: (v) => v.data, r: (v) => <span className="text-fraco whitespace-nowrap">{data(v.data)}</span> },
            { t: 'Cliente', ordenar: (v) => nomeC(v.contatoId), r: (v) => <span className="flex items-center gap-2.5 min-w-[160px]"><Avatar nome={nomeC(v.contatoId)} tamanho={28} /><span className="truncate">{nomeC(v.contatoId)}</span></span> },
            { t: 'Vendedor', ordenar: (v) => nomeU(v.vendedorId), r: (v) => <span className="text-fraco whitespace-nowrap">{nomeU(v.vendedorId)}</span>, cls: 'hidden md:table-cell' },
            { t: 'Peças', ordenar: (v) => pecasVenda(v), r: (v) => <span className="tnum text-fraco">{pecasVenda(v)}</span>, cls: 'hidden md:table-cell text-right' },
            { t: 'Canal', r: (v) => <span className="text-fraco">{v.canal}</span>, cls: 'hidden lg:table-cell' },
            { t: 'Pagamento', r: (v) => <span className="text-fraco whitespace-nowrap">{v.pagamento}</span>, cls: 'hidden xl:table-cell' },
            { t: 'Situação', ordenar: (v) => v.status, r: (v) => <Etiqueta tom={statusVenda[v.status].tom}>{statusVenda[v.status].t}</Etiqueta> },
            { t: 'Total', ordenar: (v) => totalVenda(v), r: (v) => <Dinheiro valor={totalVenda(v)} className="font-medium" />, cls: 'text-right' },
          ]}
        />
      </Cartao>
      <FormVenda aberta={!!aberta} venda={aberta?.v ?? null} contatoInicial={pega('contato') || null} onFechar={fechar} onApagar={apagar} />
    </div>
  )
}

type Form = Omit<Venda, 'id' | 'criadoEm' | 'empresaId' | 'numero'>

function FormVenda({ aberta, venda, contatoInicial, onFechar, onApagar }: { aberta: boolean; venda: Venda | null; contatoInicial: string | null; onFechar: () => void; onApagar: (v: Venda) => void }) {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar } = useAvisos()
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const produtos = useTabela('produtos')
  const vendas = useTabela('vendas')
  const [cfg] = useTabela('configs')
  const base = (): Form => ({ contatoId: contatoInicial, vendedorId: usuario!.id, itens: [], desconto: 0, pagamento: cfg?.pagamentos[0] ?? 'Pix', canal: 'WhatsApp', status: 'paga', data: hoje() })
  const [f, setF] = useState<Form>(base)
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (aberta) {
      setF(venda ? { ...venda, itens: venda.itens.map((i) => ({ ...i })) } : base())
      setErro('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, venda])
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))
  const setItem = (i: number, p: Partial<ItemVenda>) => setF((x) => ({ ...x, itens: x.itens.map((it, k) => (k === i ? { ...it, ...p } : it)) }))
  const ativos = produtos.filter((p) => p.ativo)
  const subtotal = f.itens.reduce((s, i) => s + i.quantidade * i.preco, 0)
  const bloqueado = venda ? !pode('editar', 'vendas', venda) : !pode('criar', 'vendas')

  const salvar = () => {
    if (!f.itens.length) return setErro('Adicione pelo menos um produto.')
    if (f.itens.some((i) => !i.produtoId || i.quantidade <= 0 || i.preco < 0)) return setErro('Confira produto, quantidade e preço de cada item.')
    if (f.desconto > subtotal) return setErro('O desconto é maior que o subtotal.')
    const ok = tentar(() => {
      if (venda) {
        db.editar('vendas', sessao!, venda.id, f)
        db.ajustarEstoquePorVenda(sessao!, diferenca(efeitoEstoque(venda), efeitoEstoque(f)), `Venda #${venda.numero} editada`)
      } else {
        const numero = Math.max(1000, ...vendas.map((v) => v.numero)) + 1
        db.criar('vendas', sessao!, { ...f, numero, empresaId: sessao!.empresaId! })
        db.ajustarEstoquePorVenda(sessao!, efeitoEstoque(f), `Venda #${numero}`)
        if (f.contatoId) {
          const c = contatos.find((x) => x.id === f.contatoId)
          if (c && c.status !== 'cliente' && pode('editar', 'contatos', c)) db.editar('contatos', sessao!, c.id, { status: 'cliente', ultimoContato: new Date().toISOString() }, { silencioso: true })
        }
      }
    }, venda ? 'Venda salva' : 'Venda registrada')
    if (ok) onFechar()
  }

  return (
    <Gaveta
      aberta={aberta}
      largura={620}
      titulo={venda ? `Venda #${venda.numero}` : 'Nova venda'}
      onFechar={onFechar}
      rodape={
        <>
          {venda && pode('apagar', 'vendas', venda) && <Botao variante="fantasma" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={() => onApagar(venda)}>Apagar</Botao>}
          <Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={bloqueado}>{venda ? 'Salvar venda' : 'Registrar venda'}</Botao>
        </>
      }
    >
      <fieldset disabled={bloqueado} className="flex flex-col gap-5">
        {bloqueado && <p className="text-sm text-acento-texto">Esta venda é de outro vendedor. Você pode ver, mas não editar.</p>}
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Cliente">
            {(id) => (
              <Selecao id={id} value={f.contatoId ?? ''} onChange={(e) => set('contatoId', e.target.value || null)}>
                <option value="">Consumidor (sem cadastro)</option>
                {[...contatos].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Selecao>
            )}
          </Campo>
          <Campo rotulo="Vendedor">
            {(id) => (
              <Selecao id={id} value={f.vendedorId ?? ''} onChange={(e) => set('vendedorId', e.target.value || null)} disabled={cargo === 'vendedor'}>
                {usuarios.filter((u) => u.ativo && (cargo !== 'vendedor' || u.id === usuario?.id)).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </Selecao>
            )}
          </Campo>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[13px] text-fraco">Itens</span>
            <Botao tamanho="sm" variante="fantasma" icone={<Plus className="size-3.5" />} onClick={() => set('itens', [...f.itens, { produtoId: '', quantidade: 1, preco: 0 }])}>
              Adicionar item
            </Botao>
          </div>
          <div className="flex flex-col gap-2">
            {f.itens.map((it, i) => {
              const p = produtos.find((x) => x.id === it.produtoId)
              return (
                <div key={i} className="grid grid-cols-[1fr_72px_110px_32px] gap-2 items-center">
                  <Selecao
                    aria-label="Produto"
                    value={it.produtoId}
                    onChange={(e) => {
                      const np = produtos.find((x) => x.id === e.target.value)
                      setItem(i, { produtoId: e.target.value, preco: np?.preco ?? 0 })
                    }}
                  >
                    <option value="">Escolha o produto</option>
                    {ativos.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.nome}
                        {x.tipo === 'produto' ? ` (${x.estoque} em estoque)` : ''}
                      </option>
                    ))}
                  </Selecao>
                  <Entrada aria-label="Quantidade" type="number" min={1} value={it.quantidade} onChange={(e) => setItem(i, { quantidade: Number(e.target.value) })} />
                  <Entrada aria-label="Preço unitário" type="number" min={0} step="0.01" value={it.preco} onChange={(e) => setItem(i, { preco: Number(e.target.value) })} />
                  <BotaoIcone rotulo="Tirar item" onClick={() => set('itens', f.itens.filter((_, k) => k !== i))}>
                    <X className="size-4" />
                  </BotaoIcone>
                  {p && p.tipo === 'produto' && it.quantidade > p.estoque + (venda?.itens.find((x) => x.produtoId === p.id)?.quantidade ?? 0) && (
                    <p className="col-span-4 text-xs text-acento-texto -mt-1">Só há {p.estoque} em estoque. A venda fica com estoque negativo.</p>
                  )}
                </div>
              )
            })}
            {!f.itens.length && (
              <button type="button" onClick={() => set('itens', [{ produtoId: '', quantidade: 1, preco: 0 }])} className="rounded-campo border border-dashed border-borda h-14 text-sm text-fraco hover:text-texto hover:border-fraco2">
                Adicione o primeiro produto
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Desconto (R$)">{(id) => <Entrada id={id} type="number" min={0} step="0.01" value={f.desconto} onChange={(e) => set('desconto', Number(e.target.value))} />}</Campo>
          <Campo rotulo="Data">{(id) => <Entrada id={id} type="date" value={f.data} onChange={(e) => set('data', e.target.value)} />}</Campo>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Campo rotulo="Pagamento">
            {(id) => (
              <Selecao id={id} value={f.pagamento} onChange={(e) => set('pagamento', e.target.value)}>
                {(cfg?.pagamentos ?? []).map((o) => <option key={o}>{o}</option>)}
              </Selecao>
            )}
          </Campo>
          <Campo rotulo="Canal">
            {(id) => (
              <Selecao id={id} value={f.canal} onChange={(e) => set('canal', e.target.value)}>
                {CANAIS.map((o) => <option key={o}>{o}</option>)}
              </Selecao>
            )}
          </Campo>
          <Campo rotulo="Situação">
            {(id) => (
              <Selecao id={id} value={f.status} onChange={(e) => set('status', e.target.value as StatusVenda)}>
                {Object.entries(statusVenda).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
              </Selecao>
            )}
          </Campo>
        </div>

        <div className="rounded-cx bg-fundo border border-borda p-4 flex items-end justify-between">
          <div className="text-sm text-fraco">
            <p>Subtotal {dinheiro(subtotal)}</p>
            {f.desconto > 0 && <p>Desconto {dinheiro(f.desconto)}</p>}
          </div>
          <p className="font-display text-3xl tracking-[-0.02em]">
            <Dinheiro valor={Math.max(0, subtotal - f.desconto)} />
          </p>
        </div>
        {erro && <p className="text-sm text-perigo-texto">{erro}</p>}
      </fieldset>
    </Gaveta>
  )
}
