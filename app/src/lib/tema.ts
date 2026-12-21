import { useEffect, useState, useSyncExternalStore } from 'react'

export type Tema = 'claro' | 'escuro'
const CHAVE = 'crm-t2c:tema'
const ouvintes = new Set<() => void>()

function atual(): Tema {
  return document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro'
}

/** Tema salvo; sem escolha salva, segue o sistema da pessoa (dia/noite do aparelho). */
export function temaInicial(): Tema {
  const salvo = localStorage.getItem(CHAVE)
  if (salvo === 'claro' || salvo === 'escuro') return salvo
  return matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro'
}

export function aplicarTema(t: Tema, salvar = true) {
  document.documentElement.dataset.tema = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'claro' ? '#f2f5f7' : '#0b1013')
  if (salvar) localStorage.setItem(CHAVE, t)
  ouvintes.forEach((f) => f())
}

export function useTema() {
  const tema = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    atual,
  )
  return { tema, alternar: () => aplicarTema(tema === 'claro' ? 'escuro' : 'claro') }
}

/** Cores do tema atual para os gráficos (SVG não lê as variáveis CSS direto). */
export function useCores() {
  const { tema } = useTema()
  const ler = () => {
    const cs = getComputedStyle(document.documentElement)
    const v = (n: string) => cs.getPropertyValue(n).trim()
    return { grafico: v('--grafico'), grade: v('--grafico-grade'), fraco: v('--fraco'), fraco2: v('--fraco2'), superficie: v('--superficie') }
  }
  const [cores, setCores] = useState(ler)
  useEffect(() => setCores(ler()), [tema])
  return cores
}
