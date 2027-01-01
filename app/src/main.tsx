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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
