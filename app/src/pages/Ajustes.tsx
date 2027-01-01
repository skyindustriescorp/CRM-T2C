import { useEffect, useState } from 'react'
import { ArrowUp, ArrowDown, Copy, Plus, Trash2, X } from 'lucide-react'
import { linkEmpresa } from '../lib/endereco'
import { REMOTO } from '../lib/remoto'
import { useAuth, useTabela } from '../lib/auth'
import { db, novoId } from '../lib/db'
import type { Config, Etapa, Funil, TipoEtapa } from '../lib/types'
import { Botao, BotaoIcone, Cabecalho, Campo, Cartao, Entrada, Etiqueta, Pilulas, Selecao, Tabela, TituloCartao, useAvisos } from '../components/ui'
import { dataHora } from '../lib/format'

type Aba = 'empresa' | 'funis' | 'listas' | 'integracoes' | 'historico'

export function Ajustes() {
  const { pode } = useAuth()
  const [aba, setAba] = useState<Aba>('empresa')
  const opcoes: { v: Aba; t: string }[] = [
    { v: 'empresa', t: 'Empresa' },
    { v: 'funis', t: 'Funis' },
    { v: 'listas', t: 'Listas' },
    { v: 'integracoes', t: 'Integrações' },
  ]
  if (pode('ler', 'auditoria')) opcoes.push({ v: 'historico', t: 'Histórico' })
  return (
    <div>
      <Cabecalho titulo="Ajustes" descricao="Dados da empresa, etapas do funil e as listas usadas nos cadastros." acoes={<Pilulas rotulo="Seção" valor={aba} onChange={setAba} opcoes={opcoes} />} />
      {aba === 'empresa' && <Empresa />}
      {aba === 'funis' && <Funis />}
      {aba === 'listas' && <Listas />}
      {aba === 'integracoes' && <Integracoes />}
      {aba === 'historico' && <Historico />}
    </div>
  )
}

function Empresa() {
  const { empresa, sessao, pode, cargo } = useAuth()
  const { tentar, confirmar, avisar } = useAvisos()
  const [f, setF] = useState({ nome: '', segmento: '', cidade: '', whatsapp: '' })
  useEffect(() => {
    if (empresa) setF({ nome: empresa.nome, segmento: empresa.segmento, cidade: empresa.cidade, whatsapp: empresa.whatsapp })
  }, [empresa])
  if (!empresa) return null
  const bloqueado = !pode('editar', 'empresas', empresa)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Cartao className="p-6">
        <fieldset disabled={bloqueado} className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome da empresa">{(id) => <Entrada id={id} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
          <Campo rotulo="Segmento">{(id) => <Entrada id={id} value={f.segmento} onChange={(e) => setF({ ...f, segmento: e.target.value })} />}</Campo>
          <Campo rotulo="Cidade">{(id) => <Entrada id={id} value={f.cidade} onChange={(e) => setF({ ...f, cidade: e.target.value })} />}</Campo>
          <Campo rotulo="WhatsApp da empresa" dica="É o número que o chatbot vai atender.">{(id) => <Entrada id={id} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />}</Campo>
        </fieldset>
        <div className="flex justify-end mt-6">
          {bloqueado ? <p className="text-sm text-fraco">Só o dono altera os dados da empresa.</p> : <Botao variante="primario" onClick={() => f.nome.trim() && tentar(() => db.editar('empresas', sessao!, empresa.id, f), 'Empresa salva')}>Salvar empresa</Botao>}
        </div>
      </Cartao>
      <div className="flex flex-col gap-4">
        <Cartao className="p-5">
          <p className="text-sm text-fraco">Link de acesso da equipe</p>
          <p className="text-sm font-medium mt-1 break-all">{linkEmpresa(empresa.slug)}</p>
          <p className="text-xs text-fraco2 mt-2 mb-3">Mande este link para quem você cadastrar em Equipe. Para mudar o endereço, fale com a T2C.</p>
          <Botao tamanho="sm" icone={<Copy className="size-4" />} onClick={() => navigator.clipboard?.writeText(linkEmpresa(empresa.slug)).then(() => avisar('Link copiado'), () => avisar('Não deu para copiar. Selecione o link e copie.', 'erro'))}>Copiar link</Botao>
        </Cartao>
        <Cartao className="p-5">
          <p className="text-sm text-fraco">Plano</p>
          <p className="font-display text-3xl mt-1">{empresa.plano}</p>
          <p className="text-xs text-fraco2 mt-2">Para mudar de plano, fale com a T2C.</p>
        </Cartao>
        {cargo === 'dono' && !REMOTO && (
          <Cartao className="p-5">
            <p className="text-sm font-semibold">Dados de demonstração</p>
            <p className="text-xs text-fraco mt-1 mb-4">Volta todas as contas de exemplo deste navegador ao estado original. O que você criou ou editou some.</p>
            <Botao
              variante="secundario"
              onClick={async () => {
                if (await confirmar('Restaurar dados de exemplo?', 'Tudo que foi criado, editado ou apagado neste navegador volta ao original.', 'Restaurar')) {
                  db.restaurarExemplo()
                  location.reload()
                }
              }}
            >
              Restaurar exemplo
            </Botao>
          </Cartao>
        )}
      </div>
    </div>
  )
}

function Funis() {
  const { sessao, pode } = useAuth()
  const { tentar, confirmar, avisar } = useAvisos()
  const funis = useTabela('funis')
  const negocios = useTabela('negocios')
  const [sel, setSel] = useState<string>('')
  const [rascunho, setRascunho] = useState<Funil | null>(null)
  const funil = funis.find((f) => f.id === sel) ?? funis[0]
  useEffect(() => setRascunho(funil ? JSON.parse(JSON.stringify(funil)) : null), [funil])
  const podeEditar = pode('editar', 'funis')

  const setEtapa = (i: number, p: Partial<Etapa>) => setRascunho((r) => r && { ...r, etapas: r.etapas.map((e, k) => (k === i ? { ...e, ...p } : e)) })
  const mover = (i: number, d: number) =>
    setRascunho((r) => {
      if (!r) return r
      const e = [...r.etapas]
      const j = i + d
      if (j < 0 || j >= e.length) return r
      ;[e[i], e[j]] = [e[j], e[i]]
      return { ...r, etapas: e }
    })

  const salvar = () => {
    if (!rascunho) return
    if (!rascunho.nome.trim() || rascunho.etapas.some((e) => !e.nome.trim())) return avisar('Dê nome ao funil e a todas as etapas.', 'erro')
    if (!rascunho.etapas.some((e) => e.tipo === 'aberta')) return avisar('O funil precisa de pelo menos uma etapa em andamento.', 'erro')
    tentar(() => db.editar('funis', sessao!, rascunho.id, { nome: rascunho.nome, etapas: rascunho.etapas }), 'Funil salvo')
  }

  const tirarEtapa = async (i: number) => {
    const e = rascunho!.etapas[i]
    const qtd = negocios.filter((n) => n.etapaId === e.id).length
    if (qtd) {
      if (!(await confirmar('Tirar etapa com negócios?', `${qtd} negócios estão em "${e.nome}". Eles vão para a primeira etapa do funil quando você salvar.`, 'Tirar etapa'))) return
    }
    setRascunho((r) => r && { ...r, etapas: r.etapas.filter((_, k) => k !== i) })
  }

  // ao salvar, negócios órfãos vão para a primeira etapa
  useEffect(() => {
    if (!funil) return
    const ids = new Set(funil.etapas.map((e) => e.id))
    negocios.filter((n) => n.funilId === funil.id && !ids.has(n.etapaId)).forEach((n) => {
      try {
        db.editar('negocios', sessao!, n.id, { etapaId: funil.etapas[0].id }, { silencioso: true })
      } catch {
        /* sem permissão */
      }
    })
  }, [funil, negocios, sessao])

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <Cartao className="p-2 self-start">
        {funis.map((f) => (
          <button key={f.id} onClick={() => setSel(f.id)} className={`w-full text-left rounded-campo px-3 h-10 text-sm ${f.id === funil?.id ? 'bg-suave font-medium' : 'text-fraco hover:text-texto'}`}>
            {f.nome}
          </button>
        ))}
        {pode('criar', 'funis') && (
          <Botao
            tamanho="sm"
            variante="fantasma"
            className="w-full mt-1"
            icone={<Plus className="size-3.5" />}
            onClick={() =>
              tentar(() => {
                const f = db.criar('funis', sessao!, { empresaId: sessao!.empresaId!, nome: 'Novo funil', etapas: [{ id: novoId(), nome: 'Entrada', tipo: 'aberta' }, { id: novoId(), nome: 'Em andamento', tipo: 'aberta' }, { id: novoId(), nome: 'Ganho', tipo: 'ganho' }, { id: novoId(), nome: 'Perdido', tipo: 'perdido' }] })
                setSel(f.id)
              }, 'Funil criado')
            }
          >
            Novo funil
          </Botao>
        )}
      </Cartao>
      {rascunho && (
        <Cartao className="p-6">
          <fieldset disabled={!podeEditar} className="flex flex-col gap-5">
            <Campo rotulo="Nome do funil">{(id) => <Entrada id={id} value={rascunho.nome} onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })} />}</Campo>
            <div>
              <p className="text-[13px] text-fraco mb-2">Etapas, na ordem em que aparecem no funil</p>
              <ol className="flex flex-col gap-2">
                {rascunho.etapas.map((e, i) => (
                  <li key={e.id} className="grid grid-cols-[24px_1fr_140px_auto] gap-2 items-center">
                    <span className="text-xs text-fraco2 tnum text-center">{i + 1}</span>
                    <Entrada aria-label={`Nome da etapa ${i + 1}`} value={e.nome} onChange={(ev) => setEtapa(i, { nome: ev.target.value })} />
                    <Selecao aria-label="Tipo" value={e.tipo} onChange={(ev) => setEtapa(i, { tipo: ev.target.value as TipoEtapa })}>
                      <option value="aberta">Em andamento</option>
                      <option value="ganho">Ganho</option>
                      <option value="perdido">Perdido</option>
                    </Selecao>
                    <span className="flex">
                      <BotaoIcone rotulo="Subir" onClick={() => mover(i, -1)}><ArrowUp className="size-4" /></BotaoIcone>
                      <BotaoIcone rotulo="Descer" onClick={() => mover(i, 1)}><ArrowDown className="size-4" /></BotaoIcone>
                      <BotaoIcone rotulo="Tirar etapa" onClick={() => tirarEtapa(i)} disabled={rascunho.etapas.length <= 2}><X className="size-4" /></BotaoIcone>
                    </span>
                  </li>
                ))}
              </ol>
              <Botao tamanho="sm" variante="fantasma" className="mt-2" icone={<Plus className="size-3.5" />} onClick={() => setRascunho({ ...rascunho, etapas: [...rascunho.etapas, { id: novoId(), nome: '', tipo: 'aberta' }] })}>
                Adicionar etapa
              </Botao>
            </div>
          </fieldset>
          {podeEditar && (
            <div className="flex justify-between mt-6 pt-5 border-t border-borda">
              {pode('apagar', 'funis') && funis.length > 1 ? (
                <Botao
                  variante="fantasma"
                  icone={<Trash2 className="size-4" />}
                  onClick={async () => {
                    const qtd = negocios.filter((n) => n.funilId === rascunho.id).length
                    if (qtd) return avisar(`Este funil tem ${qtd} negócios. Mova ou apague os negócios antes.`, 'erro')
                    if (await confirmar('Apagar funil?', `"${rascunho.nome}" será apagado.`)) tentar(() => db.apagar('funis', sessao!, rascunho.id), 'Funil apagado')
                  }}
                  title="Só dá para apagar funil sem negócios"
                >
                  Apagar funil
                </Botao>
              ) : <span />}
              <Botao variante="primario" onClick={salvar}>Salvar funil</Botao>
            </div>
          )}
        </Cartao>
      )}
    </div>
  )
}

const LISTAS: { k: Lista; t: string; d: string }[] = [
  { k: 'origens', t: 'Origens de contato', d: 'De onde o cliente veio.' },
  { k: 'tags', t: 'Etiquetas', d: 'Marcadores livres para filtrar contatos.' },
  { k: 'categorias', t: 'Categorias de produto', d: 'Agrupam o catálogo.' },
  { k: 'pagamentos', t: 'Formas de pagamento', d: 'Aparecem ao registrar venda.' },
  { k: 'motivosPerda', t: 'Motivos de perda', d: 'Pedidos ao mover um negócio para perdido.' },
]

type Lista = Exclude<keyof Config, 'id' | 'empresaId' | 'inicioFeito'>

function Listas() {
  const { sessao, pode } = useAuth()
  const { tentar } = useAvisos()
  const [cfg] = useTabela('configs')
  const [novo, setNovo] = useState<Record<string, string>>({})
  if (!cfg) return null
  const podeEditar = pode('editar', 'configs', cfg)
  const salvar = (k: Lista, v: string[]) => tentar(() => db.editar('configs', sessao!, cfg.id, { [k]: v }), 'Lista salva')
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {LISTAS.map(({ k, t, d }) => (
        <Cartao key={k}>
          <TituloCartao>{t}</TituloCartao>
          <div className="px-5 pb-5">
            <p className="text-xs text-fraco2 -mt-2 mb-3">{d}</p>
            <div className="flex flex-wrap gap-1.5">
              {cfg[k].map((v) => (
                <span key={v} className="inline-flex items-center gap-1 h-7 rounded-full bg-suave pl-3 pr-1 text-xs">
                  {v}
                  {podeEditar && (
                    <button aria-label={`Tirar ${v}`} className="size-5 grid place-items-center rounded-full hover:bg-borda" onClick={() => salvar(k, cfg[k].filter((x) => x !== v))}>
                      <X className="size-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {podeEditar && (
              <form
                className="flex gap-2 mt-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  const v = (novo[k] ?? '').trim()
                  if (!v || cfg[k].includes(v)) return
                  if (salvar(k, [...cfg[k], v])) setNovo({ ...novo, [k]: '' })
                }}
              >
                <Entrada aria-label={`Novo item em ${t}`} placeholder="Adicionar" value={novo[k] ?? ''} onChange={(e) => setNovo({ ...novo, [k]: e.target.value })} className="h-9" />
                <Botao tamanho="sm" type="submit">Adicionar</Botao>
              </form>
            )}
          </div>
        </Cartao>
      ))}
    </div>
  )
}

function Integracoes() {
  const itens = [
    { t: 'WhatsApp (API oficial da Meta)', d: 'Recebe e envia as mensagens do número da empresa direto na tela de Conversas.' },
    { t: 'Chatbot com IA (n8n)', d: 'Atende primeiro, responde dúvidas com o catálogo, cria o contato e escreve o resumo da conversa.' },
    { t: 'Banco de dados na nuvem', d: 'Hoje os dados ficam neste navegador. Ligado, a equipe inteira vê os mesmos dados em qualquer aparelho.' },
  ]
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {itens.map((i) => (
        <Cartao key={i.t} className="p-5 flex flex-col gap-3">
          <Etiqueta tom="neutro" ponto>Ainda não conectado</Etiqueta>
          <p className="font-semibold">{i.t}</p>
          <p className="text-sm text-fraco">{i.d}</p>
        </Cartao>
      ))}
    </div>
  )
}

function Historico() {
  const log = useTabela('auditoria')
  const usuarios = useTabela('usuarios')
  const nomes: Record<string, string> = { contatos: 'Contato', negocios: 'Negócio', vendas: 'Venda', produtos: 'Produto', movimentos: 'Estoque', tarefas: 'Tarefa', conversas: 'Conversa', usuarios: 'Equipe', funis: 'Funil', configs: 'Listas', empresas: 'Empresa', sessao: 'Acesso', suporte: 'Suporte T2C', relatorios: 'Relatório', importacao: 'Importação' }
  return (
    <Cartao>
      <Tabela
        dados={log}
        porPagina={30}
        colunas={[
          { t: 'Quando', r: (a) => <span className="tnum text-fraco whitespace-nowrap">{dataHora(a.criadoEm)}</span> },
          { t: 'Quem', r: (a) => usuarios.find((u) => u.id === a.usuarioId)?.nome ?? (a.usuarioId === 'u-t2c' ? 'Equipe T2C' : '—') },
          { t: 'Ação', r: (a) => <Etiqueta tom={a.acao === 'apagou' ? 'perigo' : a.acao === 'criou' ? 'acento' : 'neutro'}>{a.acao}</Etiqueta> },
          { t: 'Onde', r: (a) => <span className="text-fraco">{nomes[a.entidade] ?? a.entidade}</span> },
          { t: 'Detalhe', r: (a) => <span className="truncate block max-w-[320px]">{a.resumo}</span> },
        ]}
        vazio={<p className="p-6 text-sm text-fraco">Nenhuma ação registrada ainda. Tudo que alguém criar, editar, apagar ou exportar aparece aqui.</p>}
      />
    </Cartao>
  )
}
