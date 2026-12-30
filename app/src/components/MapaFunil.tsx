import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { focarLagoa, porLagoas } from './Cenario'
import { semMovimento } from './movimento'
import { compact } from '../lib/format'

export interface Etapa {
  id: string
  nome: string
  tipo: string
  qtd: number
  valor: number
}

/** O funil como mapa: cada etapa é uma lagoa do cenário, do tamanho do dinheiro que está nela. */
export function MapaFunil({ etapas }: { etapas: Etapa[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const [t, setT] = useState({ w: 0, h: 0, x: 0, y: 0 })
  useLayoutEffect(() => {
    const el = ref.current!
    const medir = () => {
      let x = 0, y = 0
      for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) {
        x += n.offsetLeft
        y += n.offsetTop
      }
      setT((a) => (a.w === el.offsetWidth && a.h === el.offsetHeight && a.x === x && a.y === y ? a : { w: el.offsetWidth, h: el.offsetHeight, x, y }))
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    ro.observe(document.body)
    return () => ro.disconnect()
  }, [])

  const pontos = useMemo(() => {
    const max = Math.max(1, ...etapas.map((e) => e.valor))
    const estreito = t.w < 620
    const cols = estreito ? 2 : etapas.length
    const lins = Math.ceil(etapas.length / cols)
    return etapas.map((e, i) => {
      const lin = Math.floor(i / cols)
      const col = lin % 2 ? cols - 1 - (i % cols) : i % cols // vai e volta, para a rota não cruzar
      const passo = t.w / cols
      const x = (col + 0.5) * passo
      const y = estreito ? ((lin + 0.5) / lins) * t.h : t.h * (i % 2 ? 0.7 : 0.34)
      const teto = Math.min(passo * (estreito ? 0.46 : 0.68), t.h * (estreito ? 0.5 / lins : 0.31))
      return { ...e, x, y, r: teto * (0.5 + 0.5 * Math.sqrt(e.valor / max)) }
    })
  }, [etapas, t.w, t.h])

  useEffect(() => {
    if (!t.w) return
    porLagoas(pontos.map((p) => ({ x: p.x + t.x, y: p.y + t.y, r: p.r, tipo: p.tipo === 'ganho' ? 1 : p.tipo === 'perdido' ? 2 : 0 })))
    return () => void porLagoas([])
  }, [pontos, t])

  const rota = pontos.filter((p) => p.tipo !== 'perdido')
  const d = rota.map((p, i) => {
    if (!i) return `M${p.x} ${p.y}`
    const a = rota[i - 1], m = (a.x + p.x) / 2
    return `C${m} ${a.y} ${m} ${p.y} ${p.x} ${p.y}`
  }).join('')

  return (
    <div ref={ref} className="relative h-[430px] md:h-[300px]">
      {t.w > 0 && (
        <svg aria-hidden className="absolute inset-0 size-full overflow-visible pointer-events-none">
          <path d={d} className="rota" />
          {!semMovimento() && [0, 1, 2].map((i) => (
            <circle key={i} r="3.2" className="barquinho">
              <animateMotion dur="14s" begin={`${i * -4.7}s`} repeatCount="indefinite" path={d} />
            </circle>
          ))}
        </svg>
      )}
      {pontos.map((p, i) => (
        <Link
          key={p.id}
          to="/funil"
          className="pino absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: p.x, top: p.y, '--i': i } as CSSProperties}
          onPointerEnter={() => focarLagoa(i)}
          onPointerLeave={() => focarLagoa(-1)}
          onFocus={() => focarLagoa(i)}
          onBlur={() => focarLagoa(-1)}
        >
          <span className="pino-cartao flex flex-col items-center text-center rounded-2xl px-3 py-1.5 leading-tight">
            <span className="flex items-center gap-1.5 text-xs whitespace-nowrap">
              <span className={`size-1.5 rounded-full ${p.tipo === 'ganho' ? 'bg-positivo' : p.tipo === 'perdido' ? 'bg-perigo' : 'bg-acento'}`} />
              {p.nome}
            </span>
            <span className="font-display text-[19px] whitespace-nowrap">{compact(p.valor)}</span>
            <span className="text-[11px] opacity-80 whitespace-nowrap">{p.qtd} {p.qtd === 1 ? 'negócio' : 'negócios'}</span>
          </span>
        </Link>
      ))}
    </div>
  )
}
