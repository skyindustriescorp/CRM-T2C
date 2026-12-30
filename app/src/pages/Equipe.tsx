import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db, hashSenha } from '../lib/db'
import { nomeCargo } from '../lib/perm'
import type { Cargo, Usuario } from '../lib/types'
import { Avatar, Botao, Cabecalho, Campo, Cartao, Dinheiro, Entrada, Etiqueta, Gaveta, Selecao, cx, useAvisos } from '../components/ui'
import { Barra } from '../components/Grafico'
import { calcPA, compact, decimal, hoje, pct, totalVenda } from '../lib/format'

/** Número pequeno do cartão. Com `para`, abre a lista que explica o número. */
function Dado({ t, v, para }: { t: string; v: string | number; para?: string }) {
  const c = <><dt className="text-[11px] text-fraco2">{t}</dt><dd className="tnum">{v}</dd></>
  return para ? <Link to={para} className="-m-1.5 p-1.5 rounded-lg hover:bg-elevado transition-colors">{c}</Link> : <div>{c}</div>
}

export function Equipe() {
  const { sessao, usuario, cargo, pode } = useAuth()
  const soEu = cargo === 'vendedor'
  const { tentar, confirmar } = useAvisos()
  const usuarios = useTabela('usuarios')
  const vendas = useTabela('vendas')
  const negocios = useTabela('negocios')
  const contatos = useTabela('contatos')
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState<{ u: Usuario | null } | null>(null)

  useEffect(() => {
    if (params.get('perfil') && usuario) setForm({ u: usuario })
  }, [params, usuario])

  const inicioMes = hoje().slice(0, 8) + '01'
  const linhas = useMemo(
    () =>
      usuarios
        .filter((u) => !soEu || u.id === usuario?.id)
        .map((u) => {
          const vm = vendas.filter((v) => v.vendedorId === u.id && v.status !== 'cancelada' && v.data >= inicioMes)
          const total = vm.reduce((s, v) => s + totalVenda(v), 0)
          return { u, total, qtd: vm.length, pa: calcPA(vm), contatos: contatos.filter((c) => c.responsavelId === u.id).length, abertos: negocios.filter((n) => n.responsavelId === u.id).length }
        })
        .sort((a, b) => Number(b.u.ativo) - Number(a.u.ativo) || b.total - a.total),
    [usuarios, vendas, contatos, negocios, inicioMes, soEu, usuario],
  )
  const mes = new Date().toLocaleDateString('pt-BR', { month: 'long' })

  return (
    <div>
      <Cabecalho
        titulo={soEu ? 'Minha meta' : 'Equipe'}
        descricao={soEu ? `Suas vendas, sua meta e sua comissão de ${mes}.` : `${usuarios.filter((u) => u.ativo).length} pessoas ativas. Vendas, metas e comissões de ${mes}.`}
        acoes={pode('criar', 'usuarios') && <Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setForm({ u: null })}>Adicionar pessoa</Botao>}
      />
      <div className="cascata grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {linhas.map(({ u, total, qtd, pa, contatos: nc, abertos }, i) => {
          const meta = u.metaMensal ? total / u.metaMensal : null
          return (
            <Cartao key={u.id} className={cx('p-5 flex flex-col gap-4', !u.ativo && 'opacity-55')}>
              <div className="flex items-center gap-3">
                <Avatar nome={u.nome} tamanho={44} />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{u.nome}{u.id === usuario?.id && <span className="text-fraco2 font-normal"> (você)</span>}</p>
                  <p className="text-xs text-fraco truncate">{u.email}</p>
                </div>
                <Etiqueta tom={u.cargo === 'dono' ? 'claro' : u.cargo === 'gerente' ? 'acento' : 'neutro'}>{u.ativo ? nomeCargo[u.cargo] : 'Desativado'}</Etiqueta>
              </div>
              <div>
                <p className="text-xs text-fraco2">Vendido em {mes}</p>
                <p className="font-display text-3xl tracking-[-0.03em] mt-1"><Dinheiro valor={total} anima /></p>
                {meta != null && (
                  <>
                    <div className="mt-2 h-1.5 rounded-full bg-suave overflow-hidden">
                      <Barra v={meta} atraso={i} className="bg-grafico" />
                    </div>
                    <p className="text-xs text-fraco mt-1.5 tnum">{pct(meta, 0)} da meta de {compact(u.metaMensal)}</p>
                  </>
                )}
              </div>
              <dl className="grid grid-cols-5 gap-2 text-sm pt-4 border-t border-borda">
                <Dado t="Vendas" v={qtd} para={`/vendas?vendedor=${u.id}&periodo=mes`} />
                <Dado t="PA" v={qtd ? decimal(pa, 1) : '—'} para={soEu ? undefined : '/relatorios?ver=pa&periodo=30'} />
                <Dado t="Comissão" v={u.comissao ? compact((total * u.comissao) / 100) : '—'} />
                <Dado t="Contatos" v={nc} para={`/contatos?responsavel=${u.id}`} />
                <Dado t="Negócios" v={abertos} para={`/funil?responsavel=${u.id}`} />
              </dl>
              {(pode('editar', 'usuarios', u) || u.id === usuario?.id) && (
                <Botao tamanho="sm" onClick={() => setForm({ u })}>{u.id === usuario?.id ? 'Editar meu perfil' : 'Editar'}</Botao>
              )}
            </Cartao>
          )
        })}
      </div>
      <FormUsuario
        aberto={!!form}
        alvo={form?.u ?? null}
        onFechar={() => {
          setForm(null)
          if (params.get('perfil')) setParams({})
        }}
        onApagar={async (u) => {
          if (await confirmar('Remover pessoa?', `${u.nome} perde o acesso e sai da equipe. Vendas e contatos dela continuam. Para só bloquear o acesso, desative em vez de remover.`, 'Remover')) {
            if (tentar(() => db.apagar('usuarios', sessao!, u.id), 'Pessoa removida')) setForm(null)
          }
        }}
      />
    </div>
  )
}

type FU = { nome: string; email: string; telefone: string; cargo: Cargo; metaMensal: number; comissao: number; ativo: boolean; senha: string }
function FormUsuario({ aberto, alvo, onFechar, onApagar }: { aberto: boolean; alvo: Usuario | null; onFechar: () => void; onApagar: (u: Usuario) => void }) {
  const { sessao, usuario, cargo, pode } = useAuth()
  const { tentar } = useAvisos()
  const todos = useTabela('usuarios')
  const [f, setF] = useState<FU>({ nome: '', email: '', telefone: '', cargo: 'vendedor', metaMensal: 0, comissao: 0, ativo: true, senha: '' })
  const [erro, setErro] = useState<Record<string, string>>({})
  useEffect(() => {
    if (aberto) {
      setF(alvo ? { nome: alvo.nome, email: alvo.email, telefone: alvo.telefone, cargo: alvo.cargo, metaMensal: alvo.metaMensal, comissao: alvo.comissao, ativo: alvo.ativo, senha: '' } : { nome: '', email: '', telefone: '', cargo: 'vendedor', metaMensal: 0, comissao: 0, ativo: true, senha: '' })
      setErro({})
    }
  }, [aberto, alvo])
  const set = <K extends keyof FU>(k: K, v: FU[K]) => setF((x) => ({ ...x, [k]: v }))
  const proprio = alvo?.id === usuario?.id
  const gestor = cargo === 'dono' || cargo === 'gerente'
  const bloqueado = alvo ? !pode('editar', 'usuarios', alvo) : !pode('criar', 'usuarios')
  const cargos: Cargo[] = cargo === 'dono' ? ['dono', 'gerente', 'vendedor'] : ['gerente', 'vendedor']

  const salvar = () => {
    const e: Record<string, string> = {}
    if (!f.nome.trim()) e.nome = 'Informe o nome.'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'E-mail inválido.'
    else if (todos.some((u) => u.email.toLowerCase() === f.email.toLowerCase() && u.id !== alvo?.id)) e.email = 'Já existe alguém com esse e-mail.'
    if (!alvo && f.senha.length < 6) e.senha = 'Mínimo de 6 caracteres.'
    if (alvo && f.senha && f.senha.length < 6) e.senha = 'Mínimo de 6 caracteres.'
    if (proprio && !f.ativo) e.ativo = 'Você não pode desativar a si mesmo.'
    setErro(e)
    if (Object.keys(e).length) return
    const { senha, ...resto } = f
    const dados = { ...resto, email: f.email.trim().toLowerCase(), ...(senha ? { senhaHash: hashSenha(senha) } : {}) }
    // quem não é gestor só muda nome, telefone e senha do próprio perfil
    const permitido = gestor ? dados : { nome: dados.nome, telefone: dados.telefone, ...(senha ? { senhaHash: hashSenha(senha) } : {}) }
    if (tentar(() => (alvo ? db.editar('usuarios', sessao!, alvo.id, permitido) : db.criar('usuarios', sessao!, { ...dados, senhaHash: hashSenha(senha), empresaId: sessao!.empresaId })), alvo ? 'Dados salvos' : 'Pessoa adicionada')) onFechar()
  }

  return (
    <Gaveta
      aberta={aberto}
      titulo={proprio ? 'Meu perfil' : alvo ? alvo.nome : 'Adicionar pessoa'}
      onFechar={onFechar}
      largura={480}
      rodape={
        <>
          {alvo && !proprio && pode('apagar', 'usuarios', alvo) && <Botao variante="fantasma" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={() => onApagar(alvo)}>Remover</Botao>}
          <Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={bloqueado}>{alvo ? 'Salvar' : 'Adicionar'}</Botao>
        </>
      }
    >
      <fieldset disabled={bloqueado} className="flex flex-col gap-4">
        <Campo rotulo="Nome" erro={erro.nome}>{(id) => <Entrada id={id} value={f.nome} onChange={(e) => set('nome', e.target.value)} />}</Campo>
        <Campo rotulo="E-mail de acesso" erro={erro.email}>{(id) => <Entrada id={id} type="email" value={f.email} disabled={!gestor} onChange={(e) => set('email', e.target.value)} />}</Campo>
        <Campo rotulo="Telefone">{(id) => <Entrada id={id} value={f.telefone} onChange={(e) => set('telefone', e.target.value)} />}</Campo>
        {gestor && (
          <>
            <Campo rotulo="Cargo" dica="Dono e gerente editam e apagam tudo. Vendedor cria e edita só o que é dele.">
              {(id) => (
                <Selecao id={id} value={f.cargo} disabled={proprio} onChange={(e) => set('cargo', e.target.value as Cargo)}>
                  {cargos.map((c) => <option key={c} value={c}>{nomeCargo[c]}</option>)}
                </Selecao>
              )}
            </Campo>
            <div className="grid grid-cols-2 gap-4">
              <Campo rotulo="Meta mensal (R$)">{(id) => <Entrada id={id} type="number" min={0} value={f.metaMensal} onChange={(e) => set('metaMensal', Number(e.target.value))} />}</Campo>
              <Campo rotulo="Comissão (%)">{(id) => <Entrada id={id} type="number" min={0} max={100} step="0.5" value={f.comissao} onChange={(e) => set('comissao', Number(e.target.value))} />}</Campo>
            </div>
          </>
        )}
        <Campo rotulo={alvo ? 'Nova senha' : 'Senha inicial'} dica={alvo ? 'Deixe em branco para manter a atual.' : 'A pessoa pode trocar depois em Meu perfil.'} erro={erro.senha}>
          {(id) => <Entrada id={id} type="password" autoComplete="new-password" value={f.senha} onChange={(e) => set('senha', e.target.value)} />}
        </Campo>
        {gestor && !proprio && (
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="size-4 accent-acento" checked={f.ativo} onChange={(e) => set('ativo', e.target.checked)} /> Acesso liberado
          </label>
        )}
        {erro.ativo && <p className="text-xs text-perigo-texto">{erro.ativo}</p>}
      </fieldset>
    </Gaveta>
  )
}
