import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Trash2, CalendarDays } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import type { Negocio } from '../lib/types'
import { Avatar, Botao, Cabecalho, Campo, Dinheiro, Entrada, Gaveta, Pilulas, Selecao, cx, useAvisos } from '../components/ui'
import { useAssentar } from '../components/movimento'
import { compact, data, hoje } from '../lib/format'

type FormNeg = Omit<Negocio, 'id' | 'criadoEm' | 'empresaId'>

export function Funil() {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar, confirmar, avisar } = useAvisos()
  const funis = useTabela('funis')
  const negocios = useTabela('negocios')
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const [cfg] = useTabela('configs')
  const [params, setParams] = useSearchParams()
  const [funilId, setFunilId] = useState('')
  const [resp, setResp] = useState(cargo === 'vendedor' ? usuario?.id ?? '' : '')
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const [aberto, setAberto] = useState<{ neg: Negocio | null; etapaId?: string } | null>(null)

  useEffect(() => {
    const nid = params.get('negocio')
    if (nid) {
      const n = negocios.find((x) => x.id === nid)
      if (n) {
        setFunilId(n.funilId)
        setAberto({ neg: n })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  const funil = funis.find((f) => f.id === funilId) ?? funis[0]
  const lista = useMemo(() => negocios.filter((n) => n.funilId === funil?.id && (!resp || n.responsavelId === resp)), [negocios, funil, resp])
  const quadro = useRef<HTMLDivElement>(null)
  useAssentar(quadro, lista)
  if (!funil) return <Cabecalho titulo="Funil" descricao="Crie um funil em Ajustes para começar." />

  const nomeC = (id: string | null) => contatos.find((c) => c.id === id)?.nome ?? 'Sem contato'
  const nomeU = (id: string | null) => usuarios.find((u) => u.id === id)?.nome ?? ''
  const abertos = lista.filter((n) => funil.etapas.find((e) => e.id === n.etapaId)?.tipo === 'aberta')

  const mover = (n: Negocio, etapaId: string) => {
    if (n.etapaId === etapaId) return
    const et = funil.etapas.find((e) => e.id === etapaId)!
    const ok = tentar(() => db.editar('negocios', sessao!, n.id, { etapaId, atualizadoEm: new Date().toISOString(), motivoPerda: et.tipo === 'perdido' ? n.motivoPerda : '' }))
    if (!ok) return
    if (et.tipo === 'perdido') {
      avisar('Movido para perdido. Escolha o motivo.')
      setAberto({ neg: { ...n, etapaId } })
    } else avisar(`Movido para ${et.nome}`)
  }

  return (
    <div>
      <Cabecalho
        titulo="Funil"
        descricao={
          <>
            {abertos.length} negócios em aberto somando <Dinheiro valor={abertos.reduce((s, n) => s + n.valor, 0)} centavos={false} className="text-texto" />. Arraste os cartões entre as etapas.
          </>
        }
        acoes={
          <>
            {funis.length > 1 && <Pilulas rotulo="Funil" valor={funil.id} onChange={setFunilId} opcoes={funis.map((f) => ({ v: f.id, t: f.nome }))} />}
            <Selecao aria-label="Responsável" value={resp} onChange={(e) => setResp(e.target.value)} className="w-auto rounded-full bg-superficie">
              <option value="">Toda a equipe</option>
              {usuarios.filter((u) => cargo !== 'vendedor' || u.id === usuario?.id).map((u) => <option key={u.id} value={u.id}>{u.id === usuario?.id ? 'Só os meus' : u.nome}</option>)}
            </Selecao>
            {pode('criar', 'negocios') && (
              <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setAberto({ neg: null, etapaId: funil.etapas[0].id })}>
                Novo negócio
              </Botao>
            )}
          </>
        }
      />

      <div className="-mx-4 sm:-mx-8 px-4 sm:px-8 overflow-x-auto pb-4">
        <div ref={quadro} className="cascata flex gap-3 min-w-max">
          {funil.etapas.map((e) => {
            const cards = lista.filter((n) => n.etapaId === e.id).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
            const total = cards.reduce((s, n) => s + n.valor, 0)
            return (
              <section
                key={e.id}
                aria-label={e.nome}
                onDragOver={(ev) => {
                  ev.preventDefault()
                  setSobre(e.id)
                }}
                onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
                onDrop={(ev) => {
                  ev.preventDefault()
                  const n = negocios.find((x) => x.id === ev.dataTransfer.getData('text/plain'))
                  setSobre(null)
                  setArrastando(null)
                  if (n) mover(n, e.id)
                }}
                className={cx('w-[288px] shrink-0 rounded-cx border flex flex-col overflow-hidden max-h-[calc(100dvh-240px)] transition-colors', sobre === e.id ? 'border-acento bg-acento-suave/40' : 'border-borda bg-superficie')}
              >
                <header className="px-4 pt-4 pb-3 border-b border-borda">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold flex items-center gap-2">
                      <span className={cx('size-2 rounded-full', e.tipo === 'ganho' ? 'bg-positivo' : e.tipo === 'perdido' ? 'bg-perigo' : 'bg-azul')} />
                      {e.nome}
                    </h2>
                    <span className="text-xs text-fraco2 tnum">{cards.length}</span>
                  </div>
                  <p className="font-display text-xl mt-2 tnum tracking-[-0.02em]">{compact(total)}</p>
                </header>
                <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-2">
                  {cards.map((n) => (
                    <article
                      key={n.id}
                      data-item={n.id}
                      data-col={e.id}
                      draggable={pode('editar', 'negocios', n)}
                      onDragStart={(ev) => {
                        ev.dataTransfer.setData('text/plain', n.id)
                        setArrastando(n.id)
                      }}
                      onDragEnd={() => setArrastando(null)}
                      onClick={() => setAberto({ neg: n })}
                      onKeyDown={(ev) => ev.key === 'Enter' && setAberto({ neg: n })}
                      tabIndex={0}
                      className={cx('rounded-[10px] bg-elevado border border-borda p-3 cursor-pointer hover:border-fraco2 hover:shadow-[0_6px_18px_rgba(15,35,45,.1)] transition-[border,opacity,box-shadow]', arrastando === n.id && 'opacity-40')}
                    >
                      <p className="text-sm font-medium leading-snug line-clamp-2">{n.titulo}</p>
                      <p className="text-xs text-fraco mt-1 truncate">{nomeC(n.contatoId)}</p>
                      <div className="flex items-center justify-between mt-3">
                        <Dinheiro valor={n.valor} className="text-sm font-semibold" />
                        <span className="flex items-center gap-2">
                          {e.tipo === 'aberta' && n.previsao && (
                            <span className={cx('flex items-center gap-1 text-[11px]', n.previsao < hoje() ? 'text-perigo-texto' : 'text-fraco2')}>
                              <CalendarDays className="size-3" />
                              {data(n.previsao)}
                            </span>
                          )}
                          {n.responsavelId && <span title={nomeU(n.responsavelId)}><Avatar nome={nomeU(n.responsavelId)} tamanho={22} /></span>}
                        </span>
                      </div>
                      {e.tipo === 'perdido' && n.motivoPerda && <p className="text-[11px] text-perigo-texto mt-2">{n.motivoPerda}</p>}
                    </article>
                  ))}
                  {!cards.length && <p className="text-xs text-fraco2 text-center py-6">Solte um cartão aqui</p>}
                </div>
              </section>
            )
          })}
        </div>
      </div>

      <FormNegocio
        aberto={!!aberto}
        neg={aberto?.neg ?? null}
        funil={funil}
        etapaInicial={aberto?.etapaId}
        motivos={cfg?.motivosPerda ?? []}
        origens={cfg?.origens ?? []}
        onFechar={() => {
          setAberto(null)
          if (params.get('negocio')) setParams({})
        }}
        onApagar={async (n) => {
          if (await confirmar('Apagar negócio?', `"${n.titulo}" sai do funil e não dá para desfazer.`)) {
            if (tentar(() => db.apagar('negocios', sessao!, n.id), 'Negócio apagado')) setAberto(null)
          }
        }}
      />
    </div>
  )
}

function FormNegocio({ aberto, neg, funil, etapaInicial, motivos, origens, onFechar, onApagar }: { aberto: boolean; neg: Negocio | null; funil: { id: string; etapas: { id: string; nome: string; tipo: string }[] }; etapaInicial?: string; motivos: string[]; origens: string[]; onFechar: () => void; onApagar: (n: Negocio) => void }) {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar } = useAvisos()
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const base = (): FormNeg => ({ funilId: funil.id, etapaId: etapaInicial ?? funil.etapas[0].id, titulo: '', contatoId: null, valor: 0, responsavelId: cargo === 'vendedor' ? usuario!.id : usuario!.id, previsao: '', origem: '', motivoPerda: '', atualizadoEm: new Date().toISOString() })
  const [f, setF] = useState<FormNeg>(base)
  const [erro, setErro] = useState<Record<string, string>>({})
  useEffect(() => {
    if (aberto) {
      setF(neg ? { ...neg } : base())
      setErro({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, neg])
  const set = <K extends keyof FormNeg>(k: K, v: FormNeg[K]) => setF((x) => ({ ...x, [k]: v }))
  const tipo = funil.etapas.find((e) => e.id === f.etapaId)?.tipo
  const bloqueado = neg ? !pode('editar', 'negocios', neg) : !pode('criar', 'negocios')

  const salvar = () => {
    const e: Record<string, string> = {}
    if (!f.titulo.trim()) e.titulo = 'Dê um nome ao negócio.'
    if (!(f.valor >= 0)) e.valor = 'Valor inválido.'
    if (tipo === 'perdido' && !f.motivoPerda) e.motivo = 'Escolha o motivo da perda.'
    setErro(e)
    if (Object.keys(e).length) return
    const dados = { ...f, atualizadoEm: new Date().toISOString() }
    if (tentar(() => (neg ? db.editar('negocios', sessao!, neg.id, dados) : db.criar('negocios', sessao!, { ...dados, empresaId: sessao!.empresaId! })), neg ? 'Negócio salvo' : 'Negócio criado')) onFechar()
  }

  return (
    <Gaveta
      aberta={aberto}
      titulo={neg ? 'Negócio' : 'Novo negócio'}
      onFechar={onFechar}
      rodape={
        <>
          {neg && pode('apagar', 'negocios', neg) && (
            <Botao variante="fantasma" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={() => onApagar(neg)}>
              Apagar
            </Botao>
          )}
          <Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={bloqueado}>{neg ? 'Salvar negócio' : 'Criar negócio'}</Botao>
        </>
      }
    >
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        {bloqueado && <p className="text-sm text-acento-texto">Este negócio é de outro vendedor. Você pode ver, mas não editar.</p>}
        <Campo rotulo="Nome do negócio" erro={erro.titulo}>{(id) => <Entrada id={id} placeholder="Ex.: Sofá Lume para Ana" value={f.titulo} onChange={(e) => set('titulo', e.target.value)} />}</Campo>
        <Campo rotulo="Contato">
          {(id) => (
            <Selecao id={id} value={f.contatoId ?? ''} onChange={(e) => set('contatoId', e.target.value || null)}>
              <option value="">Sem contato</option>
              {[...contatos].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Selecao>
          )}
        </Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Valor (R$)" erro={erro.valor}>{(id) => <Entrada id={id} type="number" min={0} step="0.01" value={f.valor} onChange={(e) => set('valor', Number(e.target.value))} />}</Campo>
          <Campo rotulo="Previsão de fechamento">{(id) => <Entrada id={id} type="date" value={f.previsao} onChange={(e) => set('previsao', e.target.value)} />}</Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Etapa">
            {(id) => (
              <Selecao id={id} value={f.etapaId} onChange={(e) => set('etapaId', e.target.value)}>
                {funil.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
              </Selecao>
            )}
          </Campo>
          <Campo rotulo="Responsável">
            {(id) => (
              <Selecao id={id} value={f.responsavelId ?? ''} onChange={(e) => set('responsavelId', e.target.value || null)} disabled={cargo === 'vendedor'}>
                <option value="">Ninguém</option>
                {usuarios.filter((u) => u.ativo && (cargo !== 'vendedor' || u.id === usuario?.id)).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </Selecao>
            )}
          </Campo>
        </div>
        <Campo rotulo="Origem">
          {(id) => (
            <Selecao id={id} value={f.origem} onChange={(e) => set('origem', e.target.value)}>
              <option value="">Escolha</option>
              {origens.map((o) => <option key={o}>{o}</option>)}
            </Selecao>
          )}
        </Campo>
        {tipo === 'perdido' && (
          <Campo rotulo="Motivo da perda" erro={erro.motivo}>
            {(id) => (
              <Selecao id={id} value={f.motivoPerda} onChange={(e) => set('motivoPerda', e.target.value)}>
                <option value="">Escolha</option>
                {motivos.map((o) => <option key={o}>{o}</option>)}
              </Selecao>
            )}
          </Campo>
        )}
        {neg && <p className="text-xs text-fraco2">Criado em {data(neg.criadoEm)}. Última mudança em {data(neg.atualizadoEm)}.</p>}
      </fieldset>
    </Gaveta>
  )
}
