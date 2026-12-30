import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Mantém a janela na tela enquanto a animação de saída toca. */
export function usePresenca(aberto: boolean, ms = 240) {
  const [montado, setMontado] = useState(aberto)
  useEffect(() => {
    if (aberto) {
      setMontado(true)
      return
    }
    const t = setTimeout(() => setMontado(false), semMovimento() ? 0 : ms)
    return () => clearTimeout(t)
  }, [aberto, ms])
  return { montado: aberto || montado, saindo: !aberto && montado }
}

/** Número que rola como odômetro. Leitor de tela e cópia usam o texto inteiro. */
export function Rolo({ texto, rapido, className = '' }: { texto: string; rapido?: boolean; className?: string }) {
  const letras = [...texto]
  return (
    <span className={`rolo ${rapido ? 'rolo-rapido' : ''} ${className}`}>
      <span className="sr-only">{texto}</span>
      <span aria-hidden className="inline-flex">
        {letras.map((c, i) => {
          const casa = letras.length - i // conta da direita, para cada casa manter o lugar
          if (!/\d/.test(c)) return <span key={`s${casa}`} className="whitespace-pre">{c}</span>
          return (
            <span key={`d${casa}`} className="rolo-casa">
              <span className="rolo-fita" style={{ '--d': c, '--i': i } as CSSProperties}>
                {'0123456789'.split('').map((n) => <span key={n}>{n}</span>)}
              </span>
            </span>
          )
        })}
      </span>
    </span>
  )
}

/** Linha de tendência que se desenha sozinha. */
export function Tendencia({ valores, className = '' }: { valores: number[]; className?: string }) {
  if (valores.length < 2) return null
  const max = Math.max(...valores), min = Math.min(...valores)
  const pts = valores.map((v, i) => [(i / (valores.length - 1)) * 100, max === min ? 50 : 92 - ((v - min) / (max - min)) * 84] as const)
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x, y] = pts[i]
    const m = (x0 + x) / 2
    d += ` C${m} ${y0} ${m} ${y} ${x} ${y}`
  }
  const fim = pts[pts.length - 1]
  return (
    <span aria-hidden className={`relative block ${className}`}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path key={d} d={d} pathLength={1} className="tendencia" vectorEffect="non-scaling-stroke" />
      </svg>
      <span key={d + 'p'} className="tendencia-ponto" style={{ left: `${fim[0]}%`, top: `${fim[1]}%` }} />
    </span>
  )
}

/** Anel de proporção (0 a 1). */
export function Anel({ v, tamanho = 40 }: { v: number; tamanho?: number }) {
  return (
    <svg aria-hidden width={tamanho} height={tamanho} viewBox="0 0 40 40" className="-rotate-90">
      <circle cx="20" cy="20" r="16" fill="none" stroke="var(--suave)" strokeWidth="5" />
      <circle cx="20" cy="20" r="16" fill="none" stroke="var(--grafico)" strokeWidth="5" strokeLinecap="round" pathLength={1} className="anel" style={{ '--v': v } as CSSProperties} opacity={v ? 1 : 0} />
    </svg>
  )
}

/** Cartões com data-item deslizam para o lugar novo quando a lista muda. */
export function useAssentar(ref: RefObject<HTMLElement | null>, dep: unknown) {
  const antes = useRef(new Map<string, { col: string; y: number }>())
  useLayoutEffect(() => {
    const raiz = ref.current
    if (!raiz) return
    const agora = new Map<string, { col: string; y: number }>()
    const primeira = antes.current.size === 0
    const calmo = semMovimento()
    raiz.querySelectorAll<HTMLElement>('[data-item]').forEach((el) => {
      const p = { col: el.dataset.col ?? '', y: el.offsetTop }
      const a = antes.current.get(el.dataset.item!)
      agora.set(el.dataset.item!, p)
      if (primeira || calmo) return
      const mola = { duration: 420, easing: 'cubic-bezier(.2,1.2,.3,1)' }
      if (a?.col === p.col) {
        if (a.y !== p.y) el.animate([{ transform: `translateY(${a.y - p.y}px)` }, { transform: 'none' }], mola)
      } else el.animate([{ transform: 'scale(1.06) rotate(1.2deg)', opacity: 0.6 }, { transform: 'none', opacity: 1 }], mola)
    })
    antes.current = agora
  }, [ref, dep])
}
