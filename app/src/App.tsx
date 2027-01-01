import { useEffect, useRef, useState } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation, type Location } from 'react-router-dom'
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

function Rotas() {
  const { destino, pagina, saindo, dir } = useTroca()
  const { sessao, usuario, empresa, cargo } = useAuth()
  if (!sessao || !usuario) return <Login />
  if (usuario.cargo === 'admin' && !sessao.empresaId) return <PainelT2C />
  if (!empresa || (!empresa.ativo && !sessao.suporte)) return <Login />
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
  return (
    <HashRouter>
      <AuthProvider>
        <AvisosProvider>
          <Rotas />
        </AvisosProvider>
      </AuthProvider>
    </HashRouter>
  )
}
