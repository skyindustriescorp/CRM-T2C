import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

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

/** Troca o tema abrindo um círculo a partir do botão. Sem suporte (ou com movimento reduzido), troca direto. */
function trocarComCirculo(t: Tema, x: number, y: number) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return aplicarTema(t)
  const raiz = document.documentElement
  raiz.dataset.trocando = ''
  const vt = document.startViewTransition(() => flushSync(() => aplicarTema(t)))
  const raio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  vt.ready
    .then(() => raiz.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${raio}px at ${x}px ${y}px)`] }, { duration: 560, easing: 'cubic-bezier(.4,0,.1,1)', pseudoElement: '::view-transition-new(root)' }))
    .catch(() => {})
  vt.finished.finally(() => delete raiz.dataset.trocando)
}

export function useTema() {
  const tema = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    atual,
  )
  return { tema, alternar: (x: number, y: number) => trocarComCirculo(tema === 'claro' ? 'escuro' : 'claro', x, y) }
}
