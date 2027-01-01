import { useEffect, useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import { useFiltro } from '../lib/filtro'
import type { Tarefa } from '../lib/types'
import { Botao, Cabecalho, Campo, Cartao, Entrada, Etiqueta, Gaveta, Pilulas, Selecao, cx, useAvisos } from '../components/ui'
import { data, hoje } from '../lib/format'

const prioridade = { alta: { t: 'Alta', tom: 'perigo' as const }, media: { t: 'Média', tom: 'aviso' as const }, baixa: { t: 'Baixa', tom: 'neutro' as const } }

export function Tarefas() {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar, confirmar } = useAvisos()
  const tarefas = useTabela('tarefas')
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const [resp, setResp] = useState(cargo === 'vendedor' ? usuario?.id ?? '' : '')
  const [ver, setVer] = useState<'abertas' | 'feitas'>('abertas')
  const [form, setForm] = useState<{ t: Tarefa | null } | null>(null)

  const { pega, muda } = useFiltro()
  const pedida = pega('tarefa')
  useEffect(() => {
    const t = tarefas.find((x) => x.id === pedida)
    if (t) setForm({ t })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedida])

  const lista = useMemo(() => tarefas.filter((t) => (!resp || t.responsavelId === resp) && (ver === 'feitas' ? t.feita : !t.feita)).sort((a, b) => a.vence.localeCompare(b.vence)), [tarefas, resp, ver])
  const h = hoje()
  const grupos = ver === 'feitas'
    ? [{ t: 'Feitas', l: lista.slice().reverse() }]
    : [
        { t: 'Atrasadas', l: lista.filter((t) => t.vence < h) },
        { t: 'Hoje', l: lista.filter((t) => t.vence === h) },
        { t: 'Próximas', l: lista.filter((t) => t.vence > h) },
      ]

  // A tarefa risca na tela antes de sair da lista.
  const [riscando, setRiscando] = useState<string[]>([])
  const alternar = (t: Tarefa) => {
    if (riscando.includes(t.id)) return
    setRiscando((r) => [...r, t.id])
    setTimeout(() => {
      setRiscando((r) => r.filter((x) => x !== t.id))
      gravar(t)
    }, 420)
  }
  const gravar = (t: Tarefa) => tentar(() => db.editar('tarefas', sessao!, t.id, { feita: !t.feita }), t.feita ? 'Tarefa reaberta' : 'Tarefa concluída')

  return (
    <div>
      <Cabecalho
        titulo="Tarefas"
        descricao={`${tarefas.filter((t) => !t.feita && t.vence < h && (!resp || t.responsavelId === resp)).length} atrasadas e ${tarefas.filter((t) => !t.feita && t.vence === h && (!resp || t.responsavelId === resp)).length} para hoje.`}
        acoes={
          <>
            <Pilulas rotulo="Ver" valor={ver} onChange={setVer} opcoes={[{ v: 'abertas', t: 'A fazer' }, { v: 'feitas', t: 'Feitas' }]} />
            <Selecao aria-label="Responsável" value={resp} onChange={(e) => setResp(e.target.value)} className="w-auto rounded-full bg-superficie">
              <option value="">Toda a equipe</option>
              {usuarios.filter((u) => cargo !== 'vendedor' || u.id === usuario?.id).map((u) => <option key={u.id} value={u.id}>{u.id === usuario?.id ? 'Só as minhas' : u.nome}</option>)}
            </Selecao>
            {pode('criar', 'tarefas') && <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setForm({ t: null })}>Nova tarefa</Botao>}
          </>
        }
      />
      <div className="cascata grid gap-4 lg:grid-cols-3">
        {grupos.map((g) => (
          <Cartao key={g.t} className={cx(ver === 'feitas' && 'lg:col-span-3')}>
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <h2 className={cx('text-[15px] font-semibold', g.t === 'Atrasadas' && g.l.length > 0 && 'text-perigo-texto')}>{g.t}</h2>
              <span className="text-xs text-fraco2 tnum">{g.l.length}</span>
            </div>
            <ul className="px-2 pb-3">
              {g.l.map((t) => {
                const podeEditar = pode('editar', 'tarefas', t)
                return (
                  <li key={t.id} className="linha flex items-start gap-3 rounded-campo px-3 py-2.5 hover:bg-elevado">
                    <input type="checkbox" aria-label={`Concluir ${t.titulo}`} className="mt-0.5 size-4 accent-acento shrink-0" checked={t.feita !== riscando.includes(t.id)} disabled={!podeEditar} onChange={() => alternar(t)} />
                    <button className="flex-1 min-w-0 text-left" onClick={() => setForm({ t })}>
                      <p className="text-sm"><span className={cx('riscado', t.feita !== riscando.includes(t.id) && 'riscado-sim')}>{t.titulo}</span></p>
                      <p className="text-xs text-fraco2 mt-0.5 truncate">
                        {data(t.vence)} · {usuarios.find((u) => u.id === t.responsavelId)?.nome ?? 'Sem responsável'}
                        {t.contatoId && ` · ${contatos.find((c) => c.id === t.contatoId)?.nome ?? ''}`}
                      </p>
                    </button>
                    <Etiqueta tom={prioridade[t.prioridade].tom}>{prioridade[t.prioridade].t}</Etiqueta>
                  </li>
                )
              })}
              {!g.l.length && <li className="px-3 py-4 text-sm text-fraco">Nada aqui.</li>}
            </ul>
          </Cartao>
        ))}
      </div>
      <FormTarefa
        aberta={!!form}
        tarefa={form?.t ?? null}
        onFechar={() => {
          setForm(null)
          if (pedida) muda({ tarefa: null })
        }}
        onApagar={async (t) => {
          if (await confirmar('Apagar tarefa?', `"${t.titulo}" será apagada.`)) if (tentar(() => db.apagar('tarefas', sessao!, t.id), 'Tarefa apagada')) setForm(null)
        }}
      />
    </div>
  )
}

type FT = Omit<Tarefa, 'id' | 'criadoEm' | 'empresaId'>
function FormTarefa({ aberta, tarefa, onFechar, onApagar }: { aberta: boolean; tarefa: Tarefa | null; onFechar: () => void; onApagar: (t: Tarefa) => void }) {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar } = useAvisos()
  const contatos = useTabela('contatos')
  const usuarios = useTabela('usuarios')
  const base = (): FT => ({ titulo: '', contatoId: null, responsavelId: usuario!.id, vence: hoje(), prioridade: 'media', feita: false })
  const [f, setF] = useState<FT>(base)
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (aberta) {
      setF(tarefa ? { ...tarefa } : base())
      setErro('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, tarefa])
  const set = <K extends keyof FT>(k: K, v: FT[K]) => setF((x) => ({ ...x, [k]: v }))
  const bloqueado = tarefa ? !pode('editar', 'tarefas', tarefa) : !pode('criar', 'tarefas')
  const salvar = () => {
    if (!f.titulo.trim()) return setErro('Escreva o que precisa ser feito.')
    if (tentar(() => (tarefa ? db.editar('tarefas', sessao!, tarefa.id, f) : db.criar('tarefas', sessao!, { ...f, empresaId: sessao!.empresaId! })), tarefa ? 'Tarefa salva' : 'Tarefa criada')) onFechar()
  }
  return (
    <Gaveta
      aberta={aberta}
      titulo={tarefa ? 'Tarefa' : 'Nova tarefa'}
      onFechar={onFechar}
      largura={460}
      rodape={
        <>
          {tarefa && pode('apagar', 'tarefas', tarefa) && <Botao variante="fantasma" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={() => onApagar(tarefa)}>Apagar</Botao>}
          <Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={bloqueado}>{tarefa ? 'Salvar tarefa' : 'Criar tarefa'}</Botao>
        </>
      }
    >
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        <Campo rotulo="O que fazer" erro={erro}>{(id) => <Entrada id={id} value={f.titulo} onChange={(e) => set('titulo', e.target.value)} />}</Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Prazo">{(id) => <Entrada id={id} type="date" value={f.vence} onChange={(e) => set('vence', e.target.value)} />}</Campo>
          <Campo rotulo="Prioridade">
            {(id) => (
              <Selecao id={id} value={f.prioridade} onChange={(e) => set('prioridade', e.target.value as FT['prioridade'])}>
                <option value="alta">Alta</option>
                <option value="media">Média</option>
                <option value="baixa">Baixa</option>
              </Selecao>
            )}
          </Campo>
        </div>
        <Campo rotulo="Contato">
          {(id) => (
            <Selecao id={id} value={f.contatoId ?? ''} onChange={(e) => set('contatoId', e.target.value || null)}>
              <option value="">Nenhum</option>
              {[...contatos].sort((a, b) => a.nome.localeCompare(b.nome)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Selecao>
          )}
        </Campo>
        <Campo rotulo="Responsável">
          {(id) => (
            <Selecao id={id} value={f.responsavelId ?? ''} onChange={(e) => set('responsavelId', e.target.value || null)} disabled={cargo === 'vendedor'}>
              {usuarios.filter((u) => u.ativo && (cargo !== 'vendedor' || u.id === usuario?.id)).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Selecao>
          )}
        </Campo>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-acento" checked={f.feita} onChange={(e) => set('feita', e.target.checked)} /> Já foi feita
        </label>
      </fieldset>
    </Gaveta>
  )
}
