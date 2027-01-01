import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Plus, Upload, Pencil, Trash2, MessageCircle, Phone, Mail, MapPin, ArrowLeft } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import { PERIODOS, desde, useFiltro } from '../lib/filtro'
import { Exportar, type DocExportar } from '../components/Exportar'
import type { Contato, StatusContato } from '../lib/types'
import { AreaTexto, Avatar, Botao, Busca, Cabecalho, Campo, Cartao, Dinheiro, Entrada, Etiqueta, Gaveta, Pilulas, Selecao, SeletorTags, Tabela, TituloCartao, Vazio, cx, useAvisos, type Tom } from '../components/ui'
import { data, dataHora, relativo, totalVenda, diaLocal, diaMes, numero } from '../lib/format'

export const statusContato: Record<StatusContato, { t: string; tom: Tom }> = {
  lead: { t: 'Lead', tom: 'acento' },
  cliente: { t: 'Cliente', tom: 'positivo' },
  inativo: { t: 'Inativo', tom: 'neutro' },
}

const vazio = (): Omit<Contato, 'id' | 'criadoEm' | 'empresaId'> => ({
  nome: '',
  telefone: '',
  email: '',
  cidade: '',
  origem: '',
  status: 'lead',
  tags: [],
  responsavelId: null,
  interesse: '',
  resumoIA: '',
  observacoes: '',
  ultimoContato: new Date().toISOString(),
})

export function FormContato({ aberto, contato, onFechar, onSalvo }: { aberto: boolean; contato?: Contato | null; onFechar: () => void; onSalvo?: (c: Contato) => void }) {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar } = useAvisos()
  const usuarios = useTabela('usuarios')
  const [cfg] = useTabela('configs')
  const [f, setF] = useState(vazio())
  const [erro, setErro] = useState<Record<string, string>>({})
  useEffect(() => {
    if (aberto) {
      setF(contato ? { ...vazio(), ...contato } : { ...vazio(), responsavelId: cargo === 'vendedor' ? usuario!.id : null })
      setErro({})
    }
  }, [aberto, contato, cargo, usuario])
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const bloqueado = contato ? !pode('editar', 'contatos', contato) : !pode('criar', 'contatos')

  const salvar = () => {
    const e: Record<string, string> = {}
    if (!f.nome.trim()) e.nome = 'Informe o nome.'
    if (!f.telefone.trim() && !f.email.trim()) e.telefone = 'Informe telefone ou e-mail.'
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'E-mail inválido.'
    setErro(e)
    if (Object.keys(e).length) return
    let salvo: Contato | null = null
    const ok = tentar(() => {
      salvo = contato ? db.editar('contatos', sessao!, contato.id, f) : db.criar('contatos', sessao!, { ...f, empresaId: sessao!.empresaId! })
    }, contato ? 'Contato salvo' : 'Contato criado')
    if (ok) {
      onSalvo?.(salvo!)
      onFechar()
    }
  }

  return (
    <Gaveta
      aberta={aberto}
      titulo={contato ? 'Editar contato' : 'Novo contato'}
      onFechar={onFechar}
      rodape={
        <>
          <Botao variante="fantasma" onClick={onFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" onClick={salvar} disabled={bloqueado}>
            {contato ? 'Salvar contato' : 'Criar contato'}
          </Botao>
        </>
      }
    >
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        {bloqueado && <p className="text-sm text-acento-texto">Este contato é de outro vendedor. Você pode ver, mas não editar.</p>}
        <Campo rotulo="Nome" erro={erro.nome}>{(id) => <Entrada id={id} value={f.nome} onChange={(e) => set('nome', e.target.value)} />}</Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="WhatsApp" erro={erro.telefone}>{(id) => <Entrada id={id} inputMode="tel" placeholder="(31) 99999-0000" value={f.telefone} onChange={(e) => set('telefone', e.target.value)} />}</Campo>
          <Campo rotulo="E-mail" erro={erro.email}>{(id) => <Entrada id={id} type="email" value={f.email} onChange={(e) => set('email', e.target.value)} />}</Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Cidade">{(id) => <Entrada id={id} value={f.cidade} onChange={(e) => set('cidade', e.target.value)} />}</Campo>
          <Campo rotulo="Origem">
            {(id) => (
              <Selecao id={id} value={f.origem} onChange={(e) => set('origem', e.target.value)}>
                <option value="">Escolha</option>
                {cfg?.origens.map((o) => <option key={o}>{o}</option>)}
              </Selecao>
            )}
          </Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Situação">
            {(id) => (
              <Selecao id={id} value={f.status} onChange={(e) => set('status', e.target.value as StatusContato)}>
                {Object.entries(statusContato).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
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
        <Campo rotulo="Interesse">{(id) => <Entrada id={id} placeholder="Ex.: sofá retrátil" value={f.interesse} onChange={(e) => set('interesse', e.target.value)} />}</Campo>
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-fraco">Etiquetas</span>
          <SeletorTags opcoes={cfg?.tags ?? []} valor={f.tags} onChange={(v) => set('tags', v)} />
        </div>
        <Campo rotulo="Resumo da conversa" dica="O chatbot vai preencher isto sozinho quando o WhatsApp estiver ligado.">{(id) => <AreaTexto id={id} value={f.resumoIA} onChange={(e) => set('resumoIA', e.target.value)} />}</Campo>
        <Campo rotulo="Observações" dica="Não guarde CPF, cartão ou dados de saúde aqui.">{(id) => <AreaTexto id={id} value={f.observacoes} onChange={(e) => set('observacoes', e.target.value)} />}</Campo>
      </fieldset>
    </Gaveta>
  )
}

export function Contatos() {
  const { pode, cargo, usuario } = useAuth()
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const [cfg] = useTabela('configs')
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [st, setSt] = useState<'todos' | StatusContato>('todos')
  const [params, setParams] = useSearchParams()
  const { pega, muda } = useFiltro()
  const origem = pega('origem'), resp = pega('responsavel'), per = pega('periodo')
  const [form, setForm] = useState(params.get('novo') === '1')

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase()
    return contatos
      .filter((c) => (st === 'todos' || c.status === st) && (!origem || c.origem === origem) && (!resp || c.responsavelId === resp))
      .filter((c) => !per || (!c.importado && diaLocal(c.criadoEm) >= desde(per)))
      .filter((c) => !t || [c.nome, c.telefone, c.email, c.cidade, c.interesse, ...c.tags].some((x) => x.toLowerCase().includes(t)))
      .sort((a, b) => b.ultimoContato.localeCompare(a.ultimoContato))
  }, [contatos, q, st, origem, resp, per])
  const nomeU = (id: string | null) => usuarios.find((u) => u.id === id)?.nome ?? '—'

  const exportar = (): DocExportar => ({
    titulo: 'Contatos',
    sub: [st === 'todos' ? 'Todos os contatos' : { lead: 'Leads', cliente: 'Clientes', inativo: 'Inativos' }[st], origem && `origem ${origem}`, resp && nomeU(resp), per && `novos: ${PERIODOS[per]?.toLowerCase()}`, q && `busca "${q}"`].filter(Boolean).join(', '),
    blocos: [{
      titulo: `${numero(lista.length)} contatos`,
      colunas: [{ t: 'Nome' }, { t: 'WhatsApp' }, { t: 'E-mail' }, { t: 'Cidade' }, { t: 'Origem' }, { t: 'Situação' }, { t: 'Responsável' }, { t: 'Interesse', extra: true }, { t: 'Etiquetas', extra: true }, { t: 'Criado em', extra: true }],
      linhas: lista.map((c) => [c.nome, c.telefone, c.email, c.cidade, c.origem, statusContato[c.status].t, nomeU(c.responsavelId), c.interesse, c.tags.join(', '), diaMes(c.criadoEm)]),
    }],
  })

  return (
    <div>
      <Cabecalho
        titulo="Contatos"
        descricao={`${contatos.length} contatos, ${contatos.filter((c) => c.status === 'cliente').length} já compraram.`}
        acoes={
          <>
            {pode('apagar', 'contatos') && contatos.length > 0 && <Exportar doc={exportar} />}
            {pode('editar', 'configs') && <Botao icone={<Upload className="size-4" />} onClick={() => nav('/importar?tipo=contatos')}>Importar</Botao>}
            {pode('criar', 'contatos') && (
              <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setForm(true)}>
                Novo contato
              </Botao>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <Busca valor={q} onChange={setQ} placeholder="Buscar por nome, telefone, cidade, etiqueta" className="w-full sm:w-80" />
        <Pilulas
          rotulo="Situação"
          valor={st}
          onChange={setSt}
          opcoes={[{ v: 'todos', t: 'Todos' }, { v: 'lead', t: 'Leads' }, { v: 'cliente', t: 'Clientes' }, { v: 'inativo', t: 'Inativos' }]}
        />
        <Selecao aria-label="Origem" value={origem} onChange={(e) => muda({ origem: e.target.value })} className="w-auto rounded-full bg-superficie">
          <option value="">Todas as origens</option>
          {cfg?.origens.map((o) => <option key={o}>{o}</option>)}
        </Selecao>
        <Selecao aria-label="Chegada" value={per} onChange={(e) => muda({ periodo: e.target.value })} className="w-auto rounded-full bg-superficie">
          <option value="">Novos e antigos</option>
          {['7', '30', '90', '180'].map((v) => <option key={v} value={v}>Novos: {PERIODOS[v].toLowerCase()}</option>)}
        </Selecao>
        <Selecao aria-label="Responsável" value={resp} onChange={(e) => muda({ responsavel: e.target.value })} className="w-auto rounded-full bg-superficie">
          <option value="">Todos os responsáveis</option>
          {usuarios.filter((u) => cargo !== 'vendedor' || u.id === usuario?.id).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Selecao>
      </div>
      <Cartao>
        <Tabela
          dados={lista}
          onLinha={(c) => nav(`/contatos/${c.id}`)}
          vazio={<Vazio titulo="Ninguém por aqui" texto={contatos.length ? 'Nenhum contato com esses filtros. Limpe a busca ou crie um contato novo.' : 'Traga sua lista de uma planilha ou da agenda do celular.'} acao={!contatos.length && pode('editar', 'configs') ? <Botao variante="primario" onClick={() => nav('/importar?tipo=contatos')}>Importar contatos</Botao> : undefined} />}
          colunas={[
            {
              t: 'Nome',
              ordenar: (c) => c.nome,
              r: (c) => (
                <span className="flex items-center gap-3 min-w-[200px]">
                  <Avatar nome={c.nome} />
                  <span className="min-w-0">
                    <span className="block font-medium truncate">{c.nome}</span>
                    <span className="block text-xs text-fraco2 truncate">{c.interesse || c.email}</span>
                  </span>
                </span>
              ),
            },
            { t: 'WhatsApp', r: (c) => <span className="tnum text-fraco whitespace-nowrap">{c.telefone}</span> },
            { t: 'Situação', ordenar: (c) => c.status, r: (c) => <Etiqueta tom={statusContato[c.status].tom}>{statusContato[c.status].t}</Etiqueta> },
            { t: 'Origem', ordenar: (c) => c.origem, r: (c) => <span className="text-fraco">{c.origem}</span>, cls: 'hidden lg:table-cell' },
            { t: 'Etiquetas', r: (c) => <span className="flex gap-1">{c.tags.slice(0, 2).map((t) => <Etiqueta key={t}>{t}</Etiqueta>)}</span>, cls: 'hidden xl:table-cell' },
            { t: 'Responsável', ordenar: (c) => nomeU(c.responsavelId), r: (c) => <span className="text-fraco whitespace-nowrap">{nomeU(c.responsavelId)}</span>, cls: 'hidden md:table-cell' },
            { t: 'Último contato', ordenar: (c) => c.ultimoContato, r: (c) => <span className="text-fraco whitespace-nowrap">{relativo(c.ultimoContato)}</span>, cls: 'text-right' },
          ]}
        />
      </Cartao>
      <FormContato
        aberto={form}
        onFechar={() => {
          setForm(false)
          if (params.get('novo')) setParams({})
        }}
        onSalvo={(c) => nav(`/contatos/${c.id}`)}
      />
    </div>
  )
}

export function ContatoDetalhe() {
  const { id } = useParams()
  const { pode, sessao } = useAuth()
  const { confirmar, tentar } = useAvisos()
  const nav = useNavigate()
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const negocios = useTabela('negocios')
  const funis = useTabela('funis')
  const vendas = useTabela('vendas')
  const conversas = useTabela('conversas')
  const tarefas = useTabela('tarefas')
  const [editar, setEditar] = useState(false)
  const c = contatos.find((x) => x.id === id)
  if (!c) return <Vazio titulo="Contato não encontrado" texto="Ele pode ter sido apagado." acao={<Botao onClick={() => nav('/contatos')}>Ver contatos</Botao>} />

  const neg = negocios.filter((n) => n.contatoId === c.id)
  const ven = vendas.filter((v) => v.contatoId === c.id)
  const conv = conversas.filter((v) => v.contatoId === c.id)
  const tar = tarefas.filter((t) => t.contatoId === c.id)
  const totalComprado = ven.filter((v) => v.status !== 'cancelada').reduce((s, v) => s + totalVenda(v), 0)
  const etapa = (eid: string) => funis.flatMap((f) => f.etapas).find((e) => e.id === eid)

  const apagar = async () => {
    if (await confirmar('Apagar contato?', `${c.nome} será apagado. Vendas e negócios continuam, mas sem o contato ligado. Não dá para desfazer.`)) {
      if (tentar(() => db.apagar('contatos', sessao!, c.id), 'Contato apagado')) nav('/contatos')
    }
  }

  return (
    <div>
      <Link to="/contatos" className="inline-flex items-center gap-1.5 text-[13px] text-fraco hover:text-texto mb-4">
        <ArrowLeft className="size-4" /> Contatos
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div className="flex items-center gap-4 min-w-0">
          <Avatar nome={c.nome} tamanho={64} />
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(24px,3vw,36px)] leading-none tracking-[-0.02em] truncate">{c.nome}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Etiqueta tom={statusContato[c.status].tom}>{statusContato[c.status].t}</Etiqueta>
              {c.tags.map((t) => <Etiqueta key={t}>{t}</Etiqueta>)}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          {pode('apagar', 'contatos', c) && (
            <Botao variante="fantasma" icone={<Trash2 className="size-4" />} onClick={apagar}>
              Apagar
            </Botao>
          )}
          <Botao icone={<Pencil className="size-4" />} onClick={() => setEditar(true)}>
            {pode('editar', 'contatos', c) ? 'Editar' : 'Ver ficha'}
          </Botao>
          <Botao variante="primario" onClick={() => nav(`/vendas?nova=1&contato=${c.id}`)}>
            Registrar venda
          </Botao>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="flex flex-col gap-4">
          <Cartao className="p-5">
            <dl className="flex flex-col gap-3 text-sm">
              <Linha icone={<Phone className="size-4" />} t="WhatsApp" v={c.telefone || '—'} />
              <Linha icone={<Mail className="size-4" />} t="E-mail" v={c.email || '—'} />
              <Linha icone={<MapPin className="size-4" />} t="Cidade" v={c.cidade || '—'} />
            </dl>
            <div className="grid grid-cols-2 gap-3 mt-5 pt-5 border-t border-borda text-sm">
              <Info t="Origem" v={c.origem || '—'} />
              <Info t="Responsável" v={usuarios.find((u) => u.id === c.responsavelId)?.nome ?? '—'} />
              <Info t="Cliente desde" v={data(c.criadoEm)} />
              <Info t="Último contato" v={relativo(c.ultimoContato)} />
            </div>
          </Cartao>
          <Cartao className="p-5">
            <p className="text-sm text-fraco">Total comprado</p>
            <p className="font-display text-4xl mt-2 tracking-[-0.03em]">
              <Dinheiro valor={totalComprado} />
            </p>
            <p className="text-xs text-fraco2 mt-1">{ven.length} {ven.length === 1 ? 'compra' : 'compras'}</p>
          </Cartao>
        </div>

        <div className="lg:col-span-2 flex flex-col gap-4">
          <Cartao className="p-5 border-acento/30">
            <h2 className="text-sm font-semibold mb-2">Resumo da conversa</h2>
            {c.resumoIA ? <p className="text-[15px] leading-relaxed">{c.resumoIA}</p> : <p className="text-sm text-fraco">Ainda sem resumo. Quando o chatbot do WhatsApp estiver ligado, ele escreve aqui depois de cada conversa.</p>}
            {c.interesse && <p className="text-sm text-fraco mt-3">Interesse: <span className="text-texto">{c.interesse}</span></p>}
            {c.observacoes && <p className="text-sm text-fraco mt-2 whitespace-pre-wrap">{c.observacoes}</p>}
          </Cartao>

          <Cartao>
            <TituloCartao>Negócios</TituloCartao>
            <ul className="px-5 pb-4">
              {neg.map((n, i) => {
                const e = etapa(n.etapaId)
                return (
                  <li key={n.id} className={cx('flex items-center justify-between gap-3 py-2.5 text-sm', i > 0 && 'border-t border-borda/60')}>
                    <Link to={`/funil?negocio=${n.id}`} className="truncate hover:text-acento-texto">{n.titulo}</Link>
                    <span className="flex items-center gap-3 shrink-0">
                      <Etiqueta tom={e?.tipo === 'ganho' ? 'positivo' : e?.tipo === 'perdido' ? 'perigo' : 'neutro'}>{e?.nome}</Etiqueta>
                      <Dinheiro valor={n.valor} className="w-24 text-right" />
                    </span>
                  </li>
                )
              })}
              {!neg.length && <li className="text-sm text-fraco py-2">Nenhum negócio aberto.</li>}
            </ul>
          </Cartao>

          <div className="grid md:grid-cols-2 gap-4">
            <Cartao>
              <TituloCartao>Compras</TituloCartao>
              <ul className="px-5 pb-4">
                {ven.slice(0, 6).map((v, i) => (
                  <li key={v.id} className={cx('flex items-center justify-between gap-3 py-2.5 text-sm', i > 0 && 'border-t border-borda/60')}>
                    <Link to={`/vendas?venda=${v.id}`} className="hover:text-acento-texto tnum">
                      #{v.numero} <span className="text-fraco2">{data(v.data)}</span>
                    </Link>
                    <Dinheiro valor={totalVenda(v)} />
                  </li>
                ))}
                {!ven.length && <li className="text-sm text-fraco py-2">Nenhuma compra ainda.</li>}
              </ul>
            </Cartao>
            <Cartao>
              <TituloCartao>Conversas e tarefas</TituloCartao>
              <ul className="px-5 pb-4">
                {conv.map((v) => (
                  <li key={v.id} className="py-2.5 text-sm">
                    <Link to={`/conversas/${v.id}`} className="flex items-center gap-2 hover:text-acento-texto">
                      <MessageCircle className="size-4 text-fraco2" /> WhatsApp <span className="text-fraco2">{dataHora(v.atualizadaEm)}</span>
                    </Link>
                  </li>
                ))}
                {tar.map((t) => (
                  <li key={t.id} className="py-2.5 text-sm border-t border-borda/60 flex justify-between gap-2">
                    <span className={cx('truncate', t.feita && 'line-through text-fraco2')}>{t.titulo}</span>
                    <span className="text-fraco2 shrink-0">{data(t.vence)}</span>
                  </li>
                ))}
                {!conv.length && !tar.length && <li className="text-sm text-fraco py-2">Nada por aqui.</li>}
              </ul>
            </Cartao>
          </div>
        </div>
      </div>
      <FormContato aberto={editar} contato={c} onFechar={() => setEditar(false)} />
    </div>
  )
}

function Linha({ icone, t, v }: { icone: React.ReactNode; t: string; v: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-fraco2" aria-hidden>{icone}</span>
      <dt className="sr-only">{t}</dt>
      <dd className="truncate">{v}</dd>
    </div>
  )
}
function Info({ t, v }: { t: string; v: string }) {
  return (
    <div>
      <p className="text-xs text-fraco2">{t}</p>
      <p className="mt-0.5 truncate">{v}</p>
    </div>
  )
}
