import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { modoArquivo, slugDoEndereco } from './lib/endereco'

// Aberto direto do arquivo, o endereço fica depois do #. Se mudar a empresa, recarrega para abrir a certa.
if (modoArquivo()) {
  const inicial = slugDoEndereco()
  window.addEventListener('hashchange', () => slugDoEndereco() !== inicial && location.reload())
}

import { REMOTO, buscarEmpresaPublica, sb } from './lib/remoto'
import { db } from './lib/db'

/** Com banco de verdade, antes de mostrar a tela: nome da empresa do endereço e, se já entrou, os dados. */
async function preparar() {
  if (!REMOTO) return
  const slug = slugDoEndereco()
  const [, sessao] = await Promise.all([slug ? buscarEmpresaPublica(slug).catch(() => null) : null, sb!.auth.getSession()])
  const guardada = JSON.parse(localStorage.getItem('crm-t2c:sessao') || 'null') as { usuarioId: string } | null
  if (sessao.data.session && guardada?.usuarioId === sessao.data.session.user.id) {
    await db.recarregar().catch(() => localStorage.removeItem('crm-t2c:sessao'))
  } else localStorage.removeItem('crm-t2c:sessao')
}

void preparar().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
