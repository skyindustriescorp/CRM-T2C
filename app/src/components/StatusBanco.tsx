import { useEffect, useState } from 'react'
import { db } from '../lib/db'
import { REMOTO, ouvirFila, pendentes } from '../lib/remoto'
import { useAvisos } from './ui'

/**
 * Só com banco de verdade: mostra "Salvando…" enquanto há mudanças a caminho,
 * avisa se o banco recusou alguma (e baixa tudo de novo) e atualiza os dados ao voltar para a aba.
 */
export function StatusBanco() {
  const { avisar } = useAvisos()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (!REMOTO) return
    const sai = ouvirFila(({ pendentes, erro }) => {
      setN(pendentes)
      if (erro) {
        avisar(`Não foi salvo: ${erro}`, 'erro')
        void db.recarregar().catch(() => {})
      }
    })
    let ultima = Date.now()
    const foco = () => {
      if (document.visibilityState !== 'visible' || pendentes() || Date.now() - ultima < 30000) return
      ultima = Date.now()
      void db.recarregar().catch(() => {})
    }
    document.addEventListener('visibilitychange', foco)
    return () => {
      sai()
      document.removeEventListener('visibilitychange', foco)
    }
  }, [avisar])
  if (!REMOTO || !n) return null
  return (
    <div role="status" className="fixed bottom-4 left-4 z-50 rounded-full bg-elevado border border-borda px-3 py-1.5 text-xs text-fraco shadow">
      Salvando…
    </div>
  )
}
