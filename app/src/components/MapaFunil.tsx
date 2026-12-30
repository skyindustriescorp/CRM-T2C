import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { pegarCena } from './cena'
import { useTema } from '../lib/tema'
import { compact } from '../lib/format'

export interface Etapa {
  id: string
  nome: string
  tipo: string
  qtd: number
  valor: number
}

/** O funil como uma operação de entregas em 3D. Cada construção é uma etapa e leva para ela. */
export function MapaFunil({ etapas, para }: { etapas: Etapa[]; para: (id: string) => string }) {
  const ref = useRef<HTMLDivElement>(null)
  const nav = useNavigate()
  const { tema } = useTema()
  // a maquete põe a etapa perdida no fim, seja qual for a ordem do funil
  const ordem = [...etapas.filter((e) => e.tipo !== 'perdido'), ...etapas.filter((e) => e.tipo === 'perdido').slice(0, 1)]
  const chave = JSON.stringify(ordem.map((e) => [e.id, e.tipo, e.valor]))

  useLayoutEffect(() => {
    const el = ref.current!
    const cena = pegarCena()
    const max = Math.max(1, ...ordem.map((e) => e.valor))
    const montar = () => cena.montar(ordem.map((e) => ({ id: e.id, tipo: e.tipo, carga: e.valor / max })), el.clientWidth < 620)
    montar()
    cena.prender(el, [...el.querySelectorAll<HTMLElement>('.placa')].map((x, i) => ({ el: x, i })))
    const ro = new ResizeObserver(() => {
      montar()
      cena.enquadrar()
    })
    ro.observe(el)
    const io = new IntersectionObserver(([x]) => cena.ver(x.isIntersecting))
    io.observe(el)
    return () => {
      ro.disconnect()
      io.disconnect()
      cena.soltar()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])
  useEffect(() => pegarCena().pedir(), [tema])

  return (
    <div
      ref={ref}
      className="maquete relative"
      onPointerMove={(e) => e.pointerType === 'mouse' && pegarCena().apontar(e.nativeEvent)}
      onPointerLeave={() => pegarCena().apontar(null)}
      onClick={() => {
        const f = pegarCena().foco
        if (f >= 0) nav(para(ordem[f].id))
      }}
    >
      {ordem.map((e, i) => (
        <Link key={e.id} to={para(e.id)} onClick={(ev) => ev.stopPropagation()} onFocus={() => pegarCena().focar(i)} onBlur={() => pegarCena().focar(-1)} className="placa" aria-label={`${e.nome}: ${compact(e.valor)}, ${e.qtd} negócios`}>
          <span className="flex items-center gap-1.5 text-[11px] opacity-80">
            <span className={`size-1.5 rounded-full ${e.tipo === 'ganho' ? 'bg-positivo' : e.tipo === 'perdido' ? 'bg-perigo' : 'bg-acento'}`} />
            {e.nome}
          </span>
          <span className="font-display text-[17px] leading-tight">
            {compact(e.valor)} <span className="font-sans text-[11px] font-normal tracking-normal opacity-75">· {e.qtd}</span>
          </span>
        </Link>
      ))}
    </div>
  )
}
