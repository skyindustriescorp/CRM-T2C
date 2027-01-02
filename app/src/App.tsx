import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation, type Location } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { AvisosProvider } from './components/ui'
import { Layout, ordemMenu } from './components/Layout'
import { semMovimento } from './components/movimento'
import { Login } from './pages/Login'
import { Painel } from './pages/Painel'
import { Contatos, ContatoDetalhe } from './pages/Contatos'
import { Funil } from './pages/Funil'
import { Vendas } from './pages/Vendas'
import { Produtos } from './pages/Produtos'
import { Conversas } from './pages/Conversas'
import { Tarefas } from './pages/Tarefas'
import { Equipe } from './pages/Equipe'
import { Relatorios } from './pages/Relatorios'
import { Ajustes } from './pages/Ajustes'
import { Importar } from './pages/Importar'
import { PainelT2C } from './pages/PainelT2C'
import { Aviso } from './pages/Aviso'
import { StatusBanco } from './components/StatusBanco'
import { db } from './lib/db'
import { irPara, modoArquivo, pastaBase, slugDoEndereco } from './lib/endereco'

const parte = (l: Location) => '/' + (l.pathname.split('/')[1] ?? '')

/** Segura a página atual por um instante para ela sair antes de a próxima entrar. */
function useTroca() {
  const destino = useLocation()
  const [mostrada, setMostrada] = useState(destino)
  const dir = useRef(0)
  const saindo = parte(destino) !== parte(mostrada)
  if (saindo) dir.current = ordemMenu(parte(destino)) >= ordemMenu(parte(mostrada)) ? 1 : -1
  useEffect(() => {
    const t = setTimeout(() => setMostrada(destino), parte(destino) !== parte(mostrada) && !semMovimento() ? 100 : 0)
    return () => clearTimeout(t)
  }, [destino, mostrada])
  return { destino, pagina: saindo ? mostrada : destino, saindo, dir: dir.current }
}

/** Página inicial (sem empresa no endereço): login da equipe T2C e painel das empresas. */
function Inicio() {
  const { sessao, usuario } = useAuth()
  const empresaId = sessao?.empresaId ?? null
  const slug = empresaId && sessao ? db.listar('empresas', sessao).find((e) => e.id === empresaId)?.slug : null
  useEffect(() => {
    if (slug) irPara(slug) // quem é de uma empresa vai direto para o endereço dela
  }, [slug])
  if (!sessao || !usuario) return <Login empresa={null} />
  if (usuario.cargo === 'admin' && !empresaId) return <PainelT2C />
  return null
}

/** Tudo que fica em salvecrm.online/nome-da-empresa. */
function AreaEmpresa({ slug }: { slug: string }) {
  const { sessao, usuario, empresa } = useAuth()
  const publica = db.empresaPublica(slug)
  if (!publica) return <Aviso titulo="Empresa não encontrada" texto={`Não existe nenhuma empresa no endereço /${slug}. Confira o link que você recebeu.`} />
  if (!sessao || !usuario || sessao.empresaId !== publica.id) return <Login empresa={publica} />
  if (!empresa) return <Login empresa={publica} />
  if (!empresa.ativo && !sessao.suporte) return <Aviso titulo="Acesso suspenso" texto={`O acesso da ${empresa.nome} está suspenso no momento. Fale com a equipe T2C para liberar.`} sair />
  return <Rotas />
}

function Rotas() {
  const { destino, pagina, saindo, dir } = useTroca()
  const { cargo } = useAuth()
  return (
    <Routes location={pagina}>
      <Route element={<Layout destino={parte(destino)} pagina={parte(pagina)} saindo={saindo} dir={dir} />}>
        <Route index element={<Painel />} />
        <Route path="conversas" element={<Conversas />} />
        <Route path="conversas/:id" element={<Conversas />} />
        <Route path="contatos" element={<Contatos />} />
        <Route path="contatos/:id" element={<ContatoDetalhe />} />
        <Route path="funil" element={<Funil />} />
        <Route path="vendas" element={<Vendas />} />
        <Route path="produtos" element={<Produtos />} />
        <Route path="tarefas" element={<Tarefas />} />
        <Route path="equipe" element={<Equipe />} />
        <Route path="relatorios" element={cargo === "vendedor" ? <Navigate to="/" replace /> : <Relatorios />} />
        <Route path="importar" element={<Importar />} />
        <Route path="ajustes" element={<Ajustes />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  // O apelido da empresa vira a "pasta" do roteador: os links internos (/vendas, /equipe...)
  // continuam iguais e o navegador mostra salvecrm.online/nome-da-empresa/vendas.
  const slug = slugDoEndereco()
  const arquivo = modoArquivo()
  const Roteador = arquivo ? HashRouter : BrowserRouter
  const base = (arquivo ? '' : pastaBase()) + (slug ? `/${slug}` : '')
  return (
    <Roteador basename={base || '/'}>
      <AuthProvider>
        <AvisosProvider>
          {slug ? <AreaEmpresa slug={slug} /> : <Inicio />}
          <StatusBanco />
        </AvisosProvider>
      </AuthProvider>
    </Roteador>
  )
}
