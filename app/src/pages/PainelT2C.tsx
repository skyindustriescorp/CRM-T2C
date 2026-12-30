import { useState } from 'react'
import { Plus, LogOut } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db, hashSenha } from '../lib/db'
import type { Empresa } from '../lib/types'
import { Botao, BotaoTema, Cabecalho, Campo, Cartao, Entrada, Etiqueta, Gaveta, Selecao, useAvisos } from '../components/ui'
import { Logo } from '../components/Layout'
import { Vidro } from '../components/vidro'
import { Cenario } from '../components/Cenario'
import { useLuzNaBorda } from '../components/movimento'
import { data } from '../lib/format'

/** Área da equipe T2C: lista as empresas clientes, cria contas e entra em modo suporte. */
export function PainelT2C() {
  const { sessao, abrirEmpresa, sair, usuario } = useAuth()
  const { tentar } = useAvisos()
  useLuzNaBorda()
  const empresas = useTabela('empresas')
  const usuarios = useTabela('usuarios')
  const [nova, setNova] = useState(false)
  const [editar, setEditar] = useState<Empresa | null>(null)

  return (
    <div className="relative min-h-dvh">
      <Cenario lugar="/equipe" calma={0.2} />
      <header className="topo sticky top-0 z-30 pt-3 px-3 sm:px-6">
        <Vidro className="barra-vidro mx-auto max-w-[1160px] h-14 rounded-full pl-5 pr-3 flex items-center gap-3">
          <Logo className="h-5 w-auto" />
          <span className="text-[13px] font-semibold hidden sm:block">Sistema CRM T2C</span>
          <Etiqueta tom="acento">Equipe T2C</Etiqueta>
          <span className="ml-auto text-sm text-fraco hidden sm:block">{usuario?.nome}</span>
          <BotaoTema />
          <Botao variante="fantasma" tamanho="sm" icone={<LogOut className="size-4" />} onClick={sair}>Sair</Botao>
        </Vidro>
      </header>
      <main className="mx-auto max-w-[1200px] px-4 sm:px-8 py-8"><div className="pagina"><div>
        <Cabecalho
          titulo="Empresas clientes"
          descricao="Cada empresa só enxerga os próprios dados. Para ajudar um cliente, entre em modo suporte: fica registrado no histórico dele."
          acoes={<Botao variante="primario" icone={<Plus className="size-4" />} onClick={() => setNova(true)}>Nova empresa</Botao>}
        />
        <div className="cascata grid gap-4 md:grid-cols-2">
          {empresas.map((e) => {
            const equipe = usuarios.filter((u) => u.empresaId === e.id)
            const dono = equipe.find((u) => u.cargo === 'dono')
            return (
              <Cartao key={e.id} className="p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-2xl tracking-[-0.02em]">{e.nome}</p>
                    <p className="text-sm text-fraco mt-1">{e.segmento} · {e.cidade}</p>
                  </div>
                  <Etiqueta tom={e.ativo ? 'acento' : 'perigo'}>{e.ativo ? e.plano : 'Suspensa'}</Etiqueta>
                </div>
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-xs text-fraco2">Dono</dt><dd className="truncate">{dono?.nome ?? '—'}</dd></div>
                  <div><dt className="text-xs text-fraco2">Usuários</dt><dd className="tnum">{equipe.length}</dd></div>
                  <div><dt className="text-xs text-fraco2">Cliente desde</dt><dd>{data(e.criadoEm)}</dd></div>
                </dl>
                <div className="flex gap-2">
                  <Botao variante="primario" tamanho="sm" disabled={!e.ativo} onClick={() => abrirEmpresa(e.id)}>Entrar em modo suporte</Botao>
                  <Botao tamanho="sm" onClick={() => setEditar(e)}>Plano e acesso</Botao>
                </div>
              </Cartao>
            )
          })}
        </div>
      </div></div></main>
      <NovaEmpresa aberta={nova} onFechar={() => setNova(false)} />
      {editar && (
        <Gaveta aberta titulo={editar.nome} onFechar={() => setEditar(null)} largura={420} rodape={<Botao variante="primario" onClick={() => setEditar(null)}>Fechar</Botao>}>
          <div className="flex flex-col gap-4">
            <Campo rotulo="Plano">
              {(id) => (
                <Selecao id={id} value={editar.plano} onChange={(ev) => tentar(() => setEditar(db.editar('empresas', sessao!, editar.id, { plano: ev.target.value as Empresa['plano'] })), 'Plano alterado')}>
                  <option>Essencial</option>
                  <option>Profissional</option>
                  <option>Completo</option>
                </Selecao>
              )}
            </Campo>
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" className="size-4 accent-acento" checked={editar.ativo} onChange={(ev) => tentar(() => setEditar(db.editar('empresas', sessao!, editar.id, { ativo: ev.target.checked })), ev.target.checked ? 'Empresa reativada' : 'Empresa suspensa')} />
              Acesso liberado (desmarque para suspender a empresa inteira)
            </label>
          </div>
        </Gaveta>
      )}
    </div>
  )
}

function NovaEmpresa({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const { sessao } = useAuth()
  const { tentar } = useAvisos()
  const usuarios = useTabela('usuarios')
  const [f, setF] = useState({ nome: '', segmento: '', cidade: '', whatsapp: '', plano: 'Essencial' as Empresa['plano'], dono: '', email: '', senha: '' })
  const [erro, setErro] = useState('')
  const salvar = () => {
    if (!f.nome.trim() || !f.dono.trim()) return setErro('Preencha o nome da empresa e do dono.')
    if (!/^\S+@\S+\.\S+$/.test(f.email)) return setErro('E-mail do dono inválido.')
    if (usuarios.some((u) => u.email.toLowerCase() === f.email.toLowerCase())) return setErro('Esse e-mail já tem conta.')
    if (f.senha.length < 6) return setErro('Senha inicial com no mínimo 6 caracteres.')
    const ok = tentar(() => {
      const e = db.criar('empresas', sessao!, { nome: f.nome, segmento: f.segmento, cidade: f.cidade, whatsapp: f.whatsapp, plano: f.plano, ativo: true })
      db.criar('usuarios', sessao!, { empresaId: e.id, nome: f.dono, email: f.email.toLowerCase(), senhaHash: hashSenha(f.senha), cargo: 'dono', telefone: '', metaMensal: 0, comissao: 0, ativo: true })
      // empresa nova já nasce com funil e listas padrão
      const s = { ...sessao!, empresaId: e.id }
      const id = () => Math.random().toString(36).slice(2, 10)
      db.criar('funis', s, { empresaId: e.id, nome: 'Vendas', etapas: [{ id: id(), nome: 'Novo lead', tipo: 'aberta' }, { id: id(), nome: 'Qualificado', tipo: 'aberta' }, { id: id(), nome: 'Proposta', tipo: 'aberta' }, { id: id(), nome: 'Ganho', tipo: 'ganho' }, { id: id(), nome: 'Perdido', tipo: 'perdido' }] })
      db.criar('configs', s, { empresaId: e.id, origens: ['WhatsApp', 'Instagram', 'Indicação', 'Site'], tags: ['VIP', 'Recompra'], categorias: ['Geral'], pagamentos: ['Pix', 'Cartão de crédito', 'Boleto', 'Dinheiro'], motivosPerda: ['Preço', 'Prazo', 'Concorrente', 'Desistiu', 'Sem resposta'] })
    }, 'Empresa criada')
    if (ok) {
      setF({ nome: '', segmento: '', cidade: '', whatsapp: '', plano: 'Essencial', dono: '', email: '', senha: '' })
      setErro('')
      onFechar()
    }
  }
  return (
    <Gaveta aberta={aberta} titulo="Nova empresa cliente" onFechar={onFechar} rodape={<><Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>Criar empresa</Botao></>}>
      <div className="flex flex-col gap-4">
        <Campo rotulo="Nome da empresa">{(id) => <Entrada id={id} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />}</Campo>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Segmento">{(id) => <Entrada id={id} value={f.segmento} onChange={(e) => setF({ ...f, segmento: e.target.value })} />}</Campo>
          <Campo rotulo="Cidade">{(id) => <Entrada id={id} value={f.cidade} onChange={(e) => setF({ ...f, cidade: e.target.value })} />}</Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="WhatsApp">{(id) => <Entrada id={id} value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />}</Campo>
          <Campo rotulo="Plano">
            {(id) => (
              <Selecao id={id} value={f.plano} onChange={(e) => setF({ ...f, plano: e.target.value as Empresa['plano'] })}>
                <option>Essencial</option>
                <option>Profissional</option>
                <option>Completo</option>
              </Selecao>
            )}
          </Campo>
        </div>
        <p className="text-sm font-semibold pt-3 border-t border-borda">Acesso do dono</p>
        <Campo rotulo="Nome do dono">{(id) => <Entrada id={id} value={f.dono} onChange={(e) => setF({ ...f, dono: e.target.value })} />}</Campo>
        <Campo rotulo="E-mail">{(id) => <Entrada id={id} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Campo>
        <Campo rotulo="Senha inicial">{(id) => <Entrada id={id} type="password" autoComplete="new-password" value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />}</Campo>
        {erro && <p className="text-sm text-perigo-texto">{erro}</p>}
      </div>
    </Gaveta>
  )
}
