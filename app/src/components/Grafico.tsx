import { useRef, useState, type CSSProperties } from 'react'
import { useVidro } from './vidro'
import { cx } from './ui'

export interface Ponto {
  rotulo: string
  valor: number
  antes?: number
}
export type Trecho = [number, number] | null

/**
 * Colunas que reagem: passar o mouse (ou o dedo) mostra o ponto, arrastar soma um trecho,
 * setas do teclado andam pelos pontos e Esc limpa.
 */
export function Grafico({ dados, trecho, onTrecho, formato, rotulo, comparar, valores }: { dados: Ponto[]; trecho: Trecho; onTrecho: (t: Trecho) => void; formato: (v: number) => string; rotulo: string; comparar?: boolean; valores?: boolean }) {
  const area = useRef<HTMLDivElement>(null)
  const lente = useRef<HTMLDivElement>(null)
  const inicio = useRef<number | null>(null)
  const [fixo, setFixo] = useState(false)
  useVidro(lente, 'leve')
  const n = dados.length
  const max = Math.max(1, ...dados.map((d) => Math.max(d.valor, comparar ? d.antes ?? 0 : 0)))
  const alt = (v: number) => (v / max) * 100

  const indice = (x: number) => {
    const r = area.current!.getBoundingClientRect()
    return Math.min(n - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * n)))
  }
  const limpar = () => {
    setFixo(false)
    onTrecho(null)
  }
  const de = trecho ? Math.min(...trecho) : 0
  const ate = trecho ? Math.max(...trecho) : 0
  const passoRotulo = Math.max(1, Math.ceil(n / 6))
  const falado = trecho ? (de === ate ? `${dados[de]?.rotulo}: ${formato(dados[de]?.valor ?? 0)}` : `${dados[de]?.rotulo} a ${dados[ate]?.rotulo}: ${formato(dados.slice(de, ate + 1).reduce((s, d) => s + d.valor, 0))}`) : 'Use as setas para ver cada ponto'

  return (
    <div className="grafico h-full flex flex-col select-none">
      <div
        ref={area}
        role="slider"
        tabIndex={0}
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={n - 1}
        aria-valuenow={trecho ? trecho[1] : n - 1}
        aria-valuetext={falado}
        className="relative flex-1 min-h-0 cursor-crosshair touch-pan-y rounded-lg"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId)
          const i = indice(e.clientX)
          inicio.current = i
          setFixo(false)
          onTrecho([i, i])
        }}
        onPointerMove={(e) => {
          const i = indice(e.clientX)
          if (inicio.current != null) {
            if (trecho?.[1] !== i || trecho?.[0] !== inicio.current) onTrecho([inicio.current, i])
          } else if (!fixo && (trecho?.[0] !== i || trecho?.[1] !== i)) onTrecho([i, i])
        }}
        onPointerUp={() => {
          setFixo(!!trecho && trecho[0] !== trecho[1])
          inicio.current = null
        }}
        onPointerCancel={() => {
          inicio.current = null
          limpar()
        }}
        onPointerLeave={() => inicio.current == null && !fixo && onTrecho(null)}
        onBlur={limpar}
        onKeyDown={(e) => {
          if (e.key === 'Escape') return limpar()
          const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
          if (!passo) return
          e.preventDefault()
          const fim = Math.min(n - 1, Math.max(0, trecho ? trecho[1] + passo : n - 1))
          setFixo(true)
          onTrecho([e.shiftKey && trecho ? trecho[0] : fim, fim])
        }}
      >
        <div className={cx('absolute inset-0 flex items-end', valores && 'top-6')}>
          {dados.map((d, i) => {
            const dentro = !!trecho && i >= de && i <= ate
            return (
              <div key={i} className="relative h-full flex-1 min-w-0 flex items-end justify-center">
                <div
                  className={cx('coluna', trecho ? (dentro ? 'coluna-ativa' : 'coluna-fraca') : i === n - 1 && 'coluna-ativa')}
                  style={{ height: `max(${d.valor ? 6 : 3}px, ${alt(d.valor)}%)`, '--i': i / n } as CSSProperties}
                />
                {valores && (
                  <span className="absolute text-xs text-fraco tnum whitespace-nowrap transition-[bottom] duration-500" style={{ bottom: `calc(${alt(d.valor)}% + 6px)` }}>
                    {formato(d.valor)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {comparar && (
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full pointer-events-none overflow-visible">
            <path className="linha-antes" vectorEffect="non-scaling-stroke" d={dados.map((d, i) => `${i ? 'L' : 'M'}${((i + 0.5) / n) * 100} ${100 - alt(d.antes ?? 0)}`).join('')} />
          </svg>
        )}
        <div ref={lente} aria-hidden className="lente lente-grafico" style={{ opacity: trecho ? 1 : 0, left: `calc(${(de / n) * 100}% - 3px)`, width: `calc(${((ate - de + 1) / n) * 100}% + 6px)` }} />
      </div>
      <div aria-hidden className="grafico-rotulos relative h-5 mt-2 text-[11px]">
        {dados.map((d, i) =>
          (n - 1 - i) % passoRotulo === 0 ? (
            <span key={i} className={cx('absolute whitespace-nowrap', n > 8 && ((n - 1 - i) / passoRotulo) % 2 === 1 && 'max-sm:hidden')} style={i === n - 1 && n > 8 ? { right: 0 } : { left: `${((i + 0.5) / n) * 100}%`, translate: '-50% 0' }}>
              {d.rotulo}
            </span>
          ) : null,
        )}
      </div>
    </div>
  )
}

/** Barra deitada que cresce até o valor. */
export function Barra({ v, className, atraso = 0 }: { v: number; className?: string; atraso?: number }) {
  return <div className={cx('barra', className)} style={{ width: `${Math.min(100, Math.max(0, v * 100))}%`, '--i': atraso } as CSSProperties} />
}
