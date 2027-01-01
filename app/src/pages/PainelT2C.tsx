import { useState } from 'react'
import { Plus, LogOut, Copy, Trash2 } from 'lucide-react'
import { useAuth, useTabela } from '../lib/auth'
import { db } from '../lib/db'
import type { Empresa } from '../lib/types'
import { Botao, BotaoIcone, BotaoTema, Cabecalho, Campo, Cartao, Entrada, Etiqueta, Gaveta, Selecao, useAvisos } from '../components/ui'
import { Logo } from '../components/Layout'
import { Vidro } from '../components/vidro'
import { Cenario } from '../components/Cenario'
import { useLuzNaBorda } from '../components/movimento'
import { data } from '../lib/format'
import { etapasPadrao, listasPadrao } from '../lib/empresaNova'
import { erroSlug, linkEmpresa, slugLivre } from '../lib/endereco'

/** Área da equipe T2C: lista as empresas clientes, cria contas e entra em modo suporte. */
export function PainelT2C() {
  const { abrirEmpresa, sair, usuario } = useAuth()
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
                    <p className="text-sm text-fraco mt-1">{[e.segmento, e.cidade].filter(Boolean).join(' · ') || 'Segmento e cidade não informados'}</p>
                  </div>
                  <Etiqueta tom={e.ativo ? 'acento' : 'perigo'}>{e.ativo ? e.plano : 'Suspensa'}</Etiqueta>
                </div>
                <CopiarLink slug={e.slug} />
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-xs text-fraco2">Dono</dt><dd className="truncate">{dono?.nome ?? '—'}</dd></div>
                  <div><dt className="text-xs text-fraco2">Usuários</dt><dd className="tnum">{equipe.length}</dd></div>
                  <div><dt className="text-xs text-fraco2">Cliente desde</dt><dd>{data(e.criadoEm)}</dd></div>
                </dl>
                <div className="flex gap-2">
                  <Botao variante="primario" tamanho="sm" disabled={!e.ativo} onClick={() => abrirEmpresa(e.id)}>Entrar em modo suporte</Botao>
                  <Botao tamanho="sm" onClick={() => setEditar(e)}>Editar</Botao>
                </div>
              </Cartao>
            )
          })}
        </div>
      </div></div></main>
      <NovaEmpresa aberta={nova} onFechar={() => setNova(false)} />
      {editar && <EditarEmpresa alvo={editar} onFechar={() => setEditar(null)} />}
    </div>
  )
}

/** Campo do endereço: mostra o link completo enquanto digita. */
function CampoEndereco({ valor, onChange, erro }: { valor: string; onChange: (v: string) => void; erro?: string }) {
  return (
    <Campo rotulo="Endereço da empresa" dica={`Link de acesso: ${linkEmpresa(valor || 'nome-da-empresa')}`} erro={erro}>
      {(id) => <Entrada id={id} value={valor} spellCheck={false} autoCapitalize="none" onChange={(e) => onChange(e.target.value.toLowerCase().replace(/\s+/g, '-'))} />}
    </Campo>
  )
}

function CopiarLink({ slug }: { slug: string }) {
  const { avisar } = useAvisos()
  const link = linkEmpresa(slug)
  return (
    <div className="flex items-center gap-2 min-w-0">
      <a href={link} className="text-sm text-fraco hover:text-texto underline-offset-2 hover:underline truncate">{link.replace(/^https?:\/\//, '')}</a>
      <BotaoIcone
        rotulo="Copiar link"
        onClick={() => {
          navigator.clipboard?.writeText(link).then(() => avisar('Link copiado'), () => avisar('Não deu para copiar. Selecione o link e copie.', 'erro'))
        }}
      >
        <Copy className="size-4" />
      </BotaoIcone>
    </div>
  )
}

function EditarEmpresa({ alvo, onFechar }: { alvo: Empresa; onFechar: () => void }) {
  const { sessao } = useAuth()
  const { tentar } = useAvisos()
  const empresas = useTabela('empresas')
  const usuarios = useTabela('usuarios')
  const [f, setF] = useState({ nome: alvo.nome, slug: alvo.slug, segmento: alvo.segmento, cidade: alvo.cidade, whatsapp: alvo.whatsapp, plano: alvo.plano, ativo: alvo.ativo })
  const [erro, setErro] = useState<Record<string, string>>({})
  const [apagando, setApagando] = useState(false)
  const [confirma, setConfirma] = useState('')
  const donos = usuarios.filter((u) => u.empresaId === alvo.id && u.cargo === 'dono')
  const [senhas, setSenhas] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))

  const salvar = () => {
    const e: Record<string, string> = {}
    if (!f.nome.trim()) e.nome = 'Informe o nome.'
    const es = erroSlug(f.slug, empresas.filter((x) => x.id !== alvo.id).map((x) => x.slug))
    if (es) e.slug = es
    setErro(e)
    if (Object.keys(e).length) return
    if (tentar(() => db.editar('empresas', sessao!, alvo.id, { ...f, nome: f.nome.trim() }), 'Empresa salva')) onFechar()
  }
  const trocarSenha = (id: string) => {
    const nova = senhas[id] ?? ''
    if (nova.length < 6) return setErro({ ...erro, [id]: 'Mínimo de 6 caracteres.' })
    if (tentar(() => db.trocarSenha(sessao!, id, nova), 'Senha trocada. Avise o dono.')) setSenhas({ ...senhas, [id]: '' })
  }
  const apagar = () => {
    if (confirma.trim().toLowerCase() !== alvo.slug) return setErro({ ...erro, apagar: `Digite ${alvo.slug} para confirmar.` })
    if (tentar(() => db.apagarEmpresa(sessao!, alvo.id), 'Empresa apagada')) onFechar()
  }

  return (
    <Gaveta
      aberta
      titulo={alvo.nome}
      onFechar={onFechar}
      largura={480}
      rodape={
        <>
          <Botao variante="fantasma" className="mr-auto" icone={<Trash2 className="size-4" />} onClick={() => setApagando(true)}>Apagar empresa</Botao>
          <Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar}>Salvar</Botao>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Campo rotulo="Nome da empresa" erro={erro.nome}>{(id) => <Entrada id={id} value={f.nome} onChange={(e) => set('nome', e.target.value)} />}</Campo>
        <CampoEndereco valor={f.slug} onChange={(v) => set('slug', v)} erro={erro.slug} />
        {f.slug !== alvo.slug && <p className="text-xs text-fraco -mt-2">O link antigo para de funcionar. Mande o novo para a empresa.</p>}
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="Segmento">{(id) => <Entrada id={id} value={f.segmento} onChange={(e) => set('segmento', e.target.value)} />}</Campo>
          <Campo rotulo="Cidade">{(id) => <Entrada id={id} value={f.cidade} onChange={(e) => set('cidade', e.target.value)} />}</Campo>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Campo rotulo="WhatsApp">{(id) => <Entrada id={id} value={f.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} />}</Campo>
          <Campo rotulo="Plano">
            {(id) => (
              <Selecao id={id} value={f.plano} onChange={(e) => set('plano', e.target.value as Empresa['plano'])}>
                <option>Essencial</option>
                <option>Profissional</option>
                <option>Completo</option>
              </Selecao>
            )}
          </Campo>
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="size-4 accent-acento" checked={f.ativo} onChange={(e) => set('ativo', e.target.checked)} />
          Acesso liberado (desmarque para suspender a empresa inteira)
        </label>

        <p className="text-sm font-semibold pt-3 border-t border-borda">Acesso do dono</p>
        {donos.length === 0 && <p className="text-sm text-fraco">Esta empresa está sem dono cadastrado.</p>}
        {donos.map((d) => (
          <div key={d.id} className="flex flex-col gap-2">
            <p className="text-sm">{d.nome} <span className="text-fraco">{d.email}</span></p>
            <div className="flex gap-2 items-start">
              <Campo rotulo={`Nova senha de ${d.nome.split(' ')[0]}`} erro={erro[d.id]} className="flex-1">
                {(id) => <Entrada id={id} type="password" autoComplete="new-password" value={senhas[d.id] ?? ''} onChange={(e) => setSenhas({ ...senhas, [d.id]: e.target.value })} />}
              </Campo>
              <Botao className="mt-[26px]" onClick={() => trocarSenha(d.id)}>Trocar</Botao>
            </div>
          </div>
        ))}

        {apagando && (
          <div className="rounded-cx border border-perigo-texto/40 p-4 flex flex-col gap-3">
            <p className="text-sm font-semibold text-perigo-texto">Apagar {alvo.nome} para sempre?</p>
            <p className="text-sm text-fraco">Some tudo: equipe, clientes, vendas, conversas, produtos e histórico. Não tem como desfazer. Para só bloquear, desmarque "Acesso liberado".</p>
            <Campo rotulo={`Digite ${alvo.slug} para confirmar`} erro={erro.apagar}>{(id) => <Entrada id={id} value={confirma} spellCheck={false} onChange={(e) => setConfirma(e.target.value)} />}</Campo>
            <div className="flex gap-2">
              <Botao variante="fantasma" onClick={() => { setApagando(false); setConfirma('') }}>Não apagar</Botao>
              <Botao variante="perigo" onClick={apagar}>Apagar para sempre</Botao>
            </div>
          </div>
        )}
      </div>
    </Gaveta>
  )
}

function NovaEmpresa({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const { sessao } = useAuth()
  const { tentar } = useAvisos()
  const usuarios = useTabela('usuarios')
  const empresas = useTabela('empresas')
  const usados = empresas.map((e) => e.slug)
  const [f, setF] = useState({ nome: '', slug: '', segmento: '', cidade: '', whatsapp: '', plano: 'Essencial' as Empresa['plano'], dono: '', email: '', senha: '' })
  const [slugMexido, setSlugMexido] = useState(false)
  const [erro, setErro] = useState('')
  const salvar = () => {
    if (!f.nome.trim() || !f.dono.trim()) return setErro('Preencha o nome da empresa e do dono.')
    const es = erroSlug(f.slug, usados)
    if (es) return setErro(`Endereço: ${es}`)
    if (!/^\S+@\S+\.\S+$/.test(f.email)) return setErro('E-mail do dono inválido.')
    if (usuarios.some((u) => u.email.toLowerCase() === f.email.toLowerCase())) return setErro('Esse e-mail já tem conta.')
    if (f.senha.length < 6) return setErro('Senha inicial com no mínimo 6 caracteres.')
    const ok = tentar(() => {
      const e = db.criar('empresas', sessao!, { nome: f.nome.trim(), slug: f.slug, segmento: f.segmento, cidade: f.cidade, whatsapp: f.whatsapp, plano: f.plano, ativo: true })
      db.criarUsuario(sessao!, { empresaId: e.id, nome: f.dono.trim(), email: f.email.trim().toLowerCase(), cargo: 'dono', telefone: '', metaMensal: 0, comissao: 0, ativo: true }, f.senha)
      // empresa nova já nasce com funil e listas padrão
      const s = { ...sessao!, empresaId: e.id }
      const id = () => Math.random().toString(36).slice(2, 10)
      db.criar('funis', s, { empresaId: e.id, nome: 'Vendas', etapas: etapasPadrao(id) })
      db.criar('configs', s, { empresaId: e.id, ...listasPadrao() })
    }, 'Empresa criada')
    if (ok) {
      setF({ nome: '', slug: '', segmento: '', cidade: '', whatsapp: '', plano: 'Essencial', dono: '', email: '', senha: '' })
      setSlugMexido(false)
      setErro('')
      onFechar()
    }
  }
  return (
    <Gaveta aberta={aberta} titulo="Nova empresa cliente" onFechar={onFechar} rodape={<><Botao variante="fantasma" onClick={onFechar}>Cancelar</Botao><Botao variante="primario" onClick={salvar}>Criar empresa</Botao></>}>
      <div className="flex flex-col gap-4">
        <Campo rotulo="Nome da empresa">{(id) => <Entrada id={id} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value, slug: slugMexido ? f.slug : e.target.value.trim() ? slugLivre(e.target.value, usados) : '' })} />}</Campo>
        <CampoEndereco valor={f.slug} onChange={(v) => { setSlugMexido(true); setF({ ...f, slug: v }) }} />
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
