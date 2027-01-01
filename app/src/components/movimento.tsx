import { Link, useNavigate } from 'react-router-dom'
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

/** Medidor em meia-lua (0 a 1). */
export function Medidor({ v }: { v: number }) {
  return (
    <svg aria-hidden viewBox="0 0 100 54" className="w-full max-w-[112px]">
      <path d="M8 50a42 42 0 0 1 84 0" fill="none" stroke="var(--suave)" strokeWidth="9" strokeLinecap="round" />
      <path d="M8 50a42 42 0 0 1 84 0" fill="none" stroke="var(--grafico)" strokeWidth="9" strokeLinecap="round" pathLength={1} className="anel" style={{ '--v': v } as CSSProperties} opacity={v ? 1 : 0} />
      {Array.from({ length: 9 }, (_, i) => {
        const a = Math.PI * (i / 8)
        return <line key={i} x1={50 - Math.cos(a) * 32} y1={50 - Math.sin(a) * 32} x2={50 - Math.cos(a) * 29} y2={50 - Math.sin(a) * 29} stroke="var(--fraco2)" strokeWidth="1" />
      })}
    </svg>
  )
}

/** Rosca com legenda. Passar o mouse em uma fatia mostra o valor no meio. */
export function Rosca({ dados, rotulo, para }: { dados: [string, number][]; rotulo: string; para: (t: string) => string }) {
  const [foco, setFoco] = useState<number | null>(null)
  const nav = useNavigate()
  const total = dados.reduce((s, d) => s + d[1], 0) || 1
  let acum = 0
  return (
    <div className="flex items-center gap-5">
      <div className="relative size-[136px] shrink-0">
        <svg aria-hidden viewBox="0 0 100 100" className="size-full -rotate-90">
          {dados.map(([t, q], i) => {
            const ini = acum / total
            acum += q
            const vao = dados.length > 1 ? 0.012 : 0
            return (
              <circle key={t} cx="50" cy="50" r="40" fill="none" stroke={`var(--r${(i % 6) + 1})`} strokeWidth={foco === i ? 16 : 11} pathLength={1} className="fatia cursor-pointer" onClick={() => nav(para(t))} opacity={foco == null || foco === i ? 1 : 0.35}
                strokeDasharray={`${Math.max(0.002, q / total - vao)} 1`} transform={`rotate(${ini * 360} 50 50)`} onPointerEnter={() => setFoco(i)} onPointerLeave={() => setFoco(null)} />
            )
          })}
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center pointer-events-none">
          <p className="font-display text-3xl leading-none"><Rolo rapido={foco != null} texto={String(foco == null ? total : dados[foco][1])} /></p>
          <p className="text-[11px] text-fraco mt-1">{foco == null ? rotulo : `${Math.round((dados[foco][1] / total) * 100)}%`}</p>
        </div>
      </div>
      <ul className="flex-1 min-w-0 text-[13px]">
        {dados.map(([t, q], i) => (
          <li key={t} onPointerEnter={() => setFoco(i)} onPointerLeave={() => setFoco(null)} className={`transition-opacity ${foco == null || foco === i ? '' : 'opacity-50'}`}>
            <Link to={para(t)} className="flex items-center gap-2 py-1 hover:text-acento-texto">
            <span className="size-2.5 rounded-full shrink-0" style={{ background: `var(--r${(i % 6) + 1})` }} />
            <span className="truncate text-fraco">{t}</span>
            <span className="ml-auto tnum font-medium">{q}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Luz na borda dos painéis: guarda onde o mouse está dentro do painel. */
export function useLuzNaBorda() {
  useEffect(() => {
    if (!matchMedia('(hover: hover)').matches) return
    const f = (e: PointerEvent) => {
      const p = (e.target as Element).closest?.<HTMLElement>('.painel')
      if (!p) return
      const r = p.getBoundingClientRect()
      p.style.setProperty('--mx', `${e.clientX - r.left}px`)
      p.style.setProperty('--my', `${e.clientY - r.top}px`)
    }
    addEventListener('pointermove', f, { passive: true })
    return () => removeEventListener('pointermove', f)
  }, [])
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
