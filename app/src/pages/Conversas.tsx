import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Bot, Send, UserCheck, CheckCheck, Trash2, ArrowLeft, Undo2 } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db, novoId } from '../lib/db'
import type { Conversa, StatusConversa } from '../lib/types'
import { Avatar, Botao, Busca, Cartao, Etiqueta, Pilulas, Vazio, cx, useAvisos, type Tom } from '../components/ui'
import { hora, relativo } from '../lib/format'
import { statusContato } from './Contatos'

const statusConv: Record<StatusConversa, { t: string; tom: Tom }> = {
  aguardando: { t: 'Esperando atendente', tom: 'perigo' },
  bot: { t: 'Com o chatbot', tom: 'acento' },
  humano: { t: 'Com atendente', tom: 'claro' },
  encerrada: { t: 'Encerrada', tom: 'neutro' },
}

export function Conversas() {
  const { id } = useParams()
  const nav = useNavigate()
  const { sessao, usuario, pode } = useAuth()
  const { tentar, confirmar } = useAvisos()
  const conversas = useTabela('conversas')
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const [filtro, setFiltro] = useState<'todas' | StatusConversa>('todas')
  const [q, setQ] = useState('')
  const [texto, setTexto] = useState('')
  const fimRef = useRef<HTMLDivElement>(null)

  const nomeC = (cid: string) => contatos.find((c) => c.id === cid)?.nome ?? 'Contato apagado'
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase()
    const ordem: Record<StatusConversa, number> = { aguardando: 0, humano: 1, bot: 2, encerrada: 3 }
    return conversas
      .filter((c) => (filtro === 'todas' || c.status === filtro) && (!t || nomeC(c.contatoId).toLowerCase().includes(t)))
      .sort((a, b) => ordem[a.status] - ordem[b.status] || b.atualizadaEm.localeCompare(a.atualizadaEm))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversas, filtro, q, contatos])
  const atual = conversas.find((c) => c.id === id)
  const contato = atual ? contatos.find((c) => c.id === atual.contatoId) : undefined

  useEffect(() => {
    fimRef.current?.scrollIntoView({ block: 'end' })
  }, [id, atual?.mensagens.length])

  useEffect(() => {
    if (atual && atual.naoLidas > 0) {
      try {
        db.editar('conversas', sessao!, atual.id, { naoLidas: 0 }, { silencioso: true })
      } catch {
        /* sem permissão para marcar: segue */
      }
    }
  }, [atual, sessao])

  const mudar = (c: Conversa, patch: Partial<Conversa>, aviso: string) => tentar(() => db.editar('conversas', sessao!, c.id, { ...patch, atualizadaEm: new Date().toISOString() }), aviso)

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!atual || !texto.trim()) return
    const msg = { id: novoId(), de: 'atendente' as const, autorId: usuario!.id, texto: texto.trim(), em: new Date().toISOString() }
    if (mudar(atual, { mensagens: [...atual.mensagens, msg], status: 'humano', atendenteId: atual.atendenteId ?? usuario!.id }, '')) setTexto('')
  }

  const contadores = (s: StatusConversa) => conversas.filter((c) => c.status === s).length

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] xl:grid-cols-[360px_1fr_300px] gap-4 h-[calc(100dvh-228px)] xl:h-[calc(100dvh-128px)] min-h-[440px] xl:min-h-[560px]">
      {/* Lista */}
      <Cartao className={cx('flex flex-col overflow-hidden', id && 'hidden lg:flex')}>
        <div className="p-4 border-b border-borda flex flex-col gap-3">
          <h1 className="font-display text-2xl tracking-[-0.02em]">Conversas</h1>
          <Busca valor={q} onChange={setQ} placeholder="Buscar contato" />
          <div className="overflow-x-auto -mx-1 px-1">
            <Pilulas
              rotulo="Filtrar"
              valor={filtro}
              onChange={setFiltro}
              opcoes={[
                { v: 'todas', t: 'Todas' },
                { v: 'aguardando', t: `Esperando ${contadores('aguardando')}` },
                { v: 'humano', t: 'Atendente' },
                { v: 'bot', t: 'Bot' },
                { v: 'encerrada', t: 'Encerradas' },
              ]}
            />
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto">
          {lista.map((c) => {
            const ult = c.mensagens[c.mensagens.length - 1]
            return (
              <li key={c.id}>
                <Link to={`/conversas/${c.id}`} className={cx('flex gap-3 px-4 py-3 border-b border-borda/60 hover:bg-elevado transition-colors', c.id === id && 'bg-elevado')}>
                  <Avatar nome={nomeC(c.contatoId)} tamanho={40} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={cx('text-sm truncate', c.naoLidas ? 'font-semibold' : 'font-medium')}>{nomeC(c.contatoId)}</p>
                      <span className="text-[11px] text-fraco2 shrink-0">{relativo(c.atualizadaEm)}</span>
                    </div>
                    <p className="text-[13px] text-fraco truncate mt-0.5">
                      {ult?.de === 'bot' ? 'Bot: ' : ult?.de === 'atendente' ? 'Você: ' : ''}
                      {ult?.texto}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <Etiqueta tom={statusConv[c.status].tom} ponto>{statusConv[c.status].t}</Etiqueta>
                      {c.naoLidas > 0 && <span className="tnum ml-auto min-w-5 h-5 px-1.5 rounded-full bg-acento text-sobre-acento text-[11px] font-semibold grid place-items-center">{c.naoLidas}</span>}
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
          {!lista.length && <li className="p-6 text-sm text-fraco text-center">Nenhuma conversa aqui.</li>}
        </ul>
      </Cartao>

      {/* Chat */}
      <Cartao className={cx('flex flex-col overflow-hidden', !id && 'hidden lg:flex')}>
        {!atual ? (
          <div className="flex-1 grid place-items-center">
            <Vazio titulo="Escolha uma conversa" texto="As mensagens do WhatsApp da empresa aparecem aqui. Quem está com o bot, quem espera atendente e quem já foi atendido." />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 px-4 h-16 border-b border-borda shrink-0">
              <button className="lg:hidden" onClick={() => nav('/conversas')} aria-label="Voltar">
                <ArrowLeft className="size-5" />
              </button>
              <Avatar nome={nomeC(atual.contatoId)} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{nomeC(atual.contatoId)}</p>
                <p className="text-xs text-fraco truncate">{contato?.telefone} · {atual.atendenteId && atual.status === 'humano' ? `Atendido por ${usuarios.find((u) => u.id === atual.atendenteId)?.nome.split(' ')[0]}` : statusConv[atual.status].t}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {atual.status !== 'humano' && atual.status !== 'encerrada' && (
                  <Botao tamanho="sm" variante="primario" icone={<UserCheck className="size-3.5" />} onClick={() => mudar(atual, { status: 'humano', atendenteId: usuario!.id }, 'Você assumiu a conversa')}>
                    Assumir
                  </Botao>
                )}
                {atual.status === 'humano' && (
                  <Botao tamanho="sm" variante="fantasma" icone={<Bot className="size-3.5" />} onClick={() => mudar(atual, { status: 'bot', atendenteId: null }, 'Conversa devolvida ao bot')}>
                    <span className="sr-only sm:not-sr-only">Devolver ao bot</span>
                  </Botao>
                )}
                {atual.status !== 'encerrada' ? (
                  <Botao tamanho="sm" variante="secundario" icone={<CheckCheck className="size-3.5" />} onClick={() => mudar(atual, { status: 'encerrada' }, 'Conversa encerrada')}>
                    <span className="sr-only sm:not-sr-only">Encerrar</span>
                  </Botao>
                ) : (
                  <Botao tamanho="sm" variante="secundario" icone={<Undo2 className="size-3.5" />} onClick={() => mudar(atual, { status: 'humano', atendenteId: usuario!.id }, 'Conversa reaberta')}>
                    <span className="sr-only sm:not-sr-only">Reabrir</span>
                  </Botao>
                )}
                {pode('apagar', 'conversas', atual) && (
                  <Botao
                    tamanho="sm"
                    variante="fantasma"
                    aria-label="Apagar conversa"
                    icone={<Trash2 className="size-3.5" />}
                    onClick={async () => {
                      if (await confirmar('Apagar conversa?', 'O histórico desta conversa some do CRM. O contato continua.')) {
                        if (tentar(() => db.apagar('conversas', sessao!, atual.id), 'Conversa apagada')) nav('/conversas')
                      }
                    }}
                  />
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 flex flex-col gap-2 bg-fundo/40">
              {atual.mensagens.map((m, i) => {
                const minha = m.de !== 'cliente'
                const autor = m.de === 'bot' ? 'Chatbot' : m.de === 'atendente' ? usuarios.find((u) => u.id === m.autorId)?.nome.split(' ')[0] : null
                const mostrarAutor = minha && atual.mensagens[i - 1]?.de !== m.de
                return (
                  <div key={m.id} className={cx('bolha flex flex-col max-w-[78%]', minha ? 'self-end items-end' : 'self-start items-start')}>
                    {mostrarAutor && <span className="text-[11px] text-fraco2 mb-1 flex items-center gap-1">{m.de === 'bot' && <Bot className="size-3" />}{autor}</span>}
                    <div
                      className={cx(
                        'rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed',
                        m.de === 'cliente' && 'bg-suave rounded-bl-md',
                        m.de === 'bot' && 'bg-acento-suave text-acento-texto border border-acento/20 rounded-br-md',
                        m.de === 'atendente' && 'bg-acento text-sobre-acento rounded-br-md',
                      )}
                    >
                      {m.texto}
                    </div>
                    <span className="text-[10px] text-fraco2 mt-1 tnum">{hora(m.em)}</span>
                  </div>
                )
              })}
              <div ref={fimRef} />
            </div>
            <form onSubmit={enviar} className="border-t border-borda p-3 flex items-end gap-2 shrink-0">
              <textarea
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    enviar(e)
                  }
                }}
                rows={1}
                aria-label="Mensagem"
                placeholder={atual.status === 'bot' ? 'Escrever assume a conversa no lugar do bot' : 'Escreva uma mensagem'}
                className="flex-1 resize-none rounded-2xl bg-fundo border border-borda px-4 py-2.5 text-sm outline-none focus:border-acento max-h-32"
              />
              <Botao type="submit" variante="primario" aria-label="Enviar" disabled={!texto.trim()} className="size-10 !px-0">
                <Send className="size-4" />
              </Botao>
            </form>
            <p className="px-4 pb-2 text-[11px] text-fraco2">WhatsApp ainda não conectado: a mensagem fica registrada só no CRM.</p>
          </>
        )}
      </Cartao>

      {/* Ficha lateral */}
      <Cartao className="hidden xl:flex flex-col overflow-y-auto">
        {contato ? (
          <div className="p-5 flex flex-col gap-4">
            <div className="flex flex-col items-center text-center gap-2 pt-2">
              <Avatar nome={contato.nome} tamanho={64} />
              <p className="font-semibold">{contato.nome}</p>
              <Etiqueta tom={statusContato[contato.status].tom}>{statusContato[contato.status].t}</Etiqueta>
            </div>
            <div className="rounded-[10px] bg-fundo border border-borda p-3">
              <p className="text-xs text-fraco2 mb-1">Resumo do chatbot</p>
              <p className="text-sm leading-relaxed">{contato.resumoIA || 'Sem resumo ainda.'}</p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-fraco2">Interesse</dt><dd>{contato.interesse || '—'}</dd></div>
              <div><dt className="text-xs text-fraco2">Origem</dt><dd>{contato.origem || '—'}</dd></div>
              <div><dt className="text-xs text-fraco2">Cidade</dt><dd>{contato.cidade || '—'}</dd></div>
              <div><dt className="text-xs text-fraco2">Etiquetas</dt><dd>{contato.tags.join(', ') || '—'}</dd></div>
            </dl>
            <div className="flex flex-col gap-2">
              <Botao onClick={() => nav(`/contatos/${contato.id}`)}>Abrir ficha completa</Botao>
              <Botao variante="primario" onClick={() => nav(`/vendas?nova=1&contato=${contato.id}`)}>Registrar venda</Botao>
            </div>
          </div>
        ) : (
          <p className="p-5 text-sm text-fraco">A ficha do contato aparece aqui.</p>
        )}
      </Cartao>
    </div>
  )
}
