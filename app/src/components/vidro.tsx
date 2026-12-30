import { useEffect, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from 'react'

/**
 * Vidro líquido: além do desfoque, a borda entorta o que passa por trás, como uma lente.
 * A curvatura (backdrop-filter com filtro SVG) só existe no Chrome, Edge e Opera.
 * Nos outros navegadores fica o vidro fosco comum, definido no CSS (.vidro).
 */
const SVG = 'http://www.w3.org/2000/svg'
export const curvaVidro = typeof navigator !== 'undefined' && 'userAgentData' in navigator

const POT = typeof CSS !== 'undefined' && CSS.supports('corner-shape', 'squircle') ? 4 : 2

let defs: SVGDefsElement | null = null
function pegarDefs() {
  if (defs?.isConnected) return defs
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'
  defs = document.createElementNS(SVG, 'defs')
  svg.append(defs)
  document.body.append(svg)
  return defs
}

/** Mapa de deslocamento: vermelho = desvio em x, verde = desvio em y. Neutro no meio, forte na borda. */
function mapa(w: number, h: number, raio: number, aro: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(w, h)
  const r = Math.min(raio, w / 2, h / 2)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2
      const py = y + 0.5 - h / 2
      const qx = Math.abs(px) - (w / 2 - r)
      const qy = Math.abs(py) - (h / 2 - r)
      let nx = 0, ny = 0, dentro: number
      if (qx > 0 && qy > 0) {
        // canto redondo (potência 2) ou squircle (potência 4), igual ao recorte do CSS
        const l = (qx ** POT + qy ** POT) ** (1 / POT) || 1
        const ax = qx ** (POT - 1), ay = qy ** (POT - 1), k = Math.hypot(ax, ay) || 1
        nx = (ax / k) * Math.sign(px)
        ny = (ay / k) * Math.sign(py)
        dentro = r - l
      } else if (qx > qy) {
        nx = Math.sign(px)
        dentro = r - qx
      } else {
        ny = Math.sign(py)
        dentro = r - qy
      }
      const t = Math.min(1, Math.max(0, 1 - dentro / aro))
      const f = t * t
      const i = (y * w + x) * 4
      img.data[i] = 128 - nx * f * 127
      img.data[i + 1] = 128 - ny * f * 127
      img.data[i + 2] = 128
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c.toDataURL()
}

const TIPOS = {
  /** Barras e menus: fosco no meio, curva na borda. */
  barra: { aro: 18, forca: 46, antes: 'blur(8px)', depois: 'saturate(170%)' },
  /** Lente que passeia por cima do texto: limpa no meio, só a borda entorta. */
  lente: { aro: 9, forca: 20, antes: '', depois: 'saturate(140%)' },
  /** Sobre o gráfico: curva mínima, para não deformar as colunas. */
  leve: { aro: 7, forca: 9, antes: '', depois: 'saturate(125%)' },
}
export type TipoVidro = keyof typeof TIPOS

let serie = 0
export function useVidro(ref: RefObject<HTMLElement | null>, tipo: TipoVidro, ligado = true) {
  useEffect(() => {
    const el = ref.current
    if (!el || !curvaVidro || !ligado) return
    const cfg = TIPOS[tipo]
    const id = `vidro-${++serie}`
    const filtro = document.createElementNS(SVG, 'filter')
    filtro.id = id
    filtro.setAttribute('color-interpolation-filters', 'sRGB')
    filtro.setAttribute('filterUnits', 'userSpaceOnUse')
    filtro.setAttribute('x', '0')
    filtro.setAttribute('y', '0')
    const imagem = document.createElementNS(SVG, 'feImage')
    imagem.setAttribute('preserveAspectRatio', 'none')
    imagem.setAttribute('result', 'm')
    const desvio = document.createElementNS(SVG, 'feDisplacementMap')
    for (const [k, v] of Object.entries({ in: 'SourceGraphic', in2: 'm', scale: cfg.forca, xChannelSelector: 'R', yChannelSelector: 'G' })) desvio.setAttribute(k, String(v))
    filtro.append(imagem, desvio)
    pegarDefs().append(filtro)

    let w0 = 0, h0 = 0, espera = 0
    const medir = () => {
      const w = el.offsetWidth, h = el.offsetHeight
      if (!w || !h || (w === w0 && h === h0)) return
      w0 = w
      h0 = h
      const raio = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
      for (const n of [filtro, imagem]) {
        n.setAttribute('width', String(w))
        n.setAttribute('height', String(h))
      }
      imagem.setAttribute('href', mapa(w, h, raio, Math.min(cfg.aro, h / 2)))
      el.style.backdropFilter = `${cfg.antes} url(#${id}) ${cfg.depois}`
    }
    medir()
    // Espera o tamanho assentar: refazer o mapa a cada quadro da animação sairia caro.
    const ro = new ResizeObserver(() => {
      clearTimeout(espera)
      espera = window.setTimeout(medir, 60)
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      clearTimeout(espera)
      filtro.remove()
      el.style.backdropFilter = ''
    }
  }, [ref, tipo, ligado])
}

export function Vidro({ className = '', children, ...p }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useVidro(ref, 'barra')
  return (
    <div ref={ref} {...p} className={`vidro ${className}`}>
      {children}
    </div>
  )
}

/**
 * Lente de vidro que desliza até o item ativo do grupo.
 * Vai dentro de um pai com position: relative; o item ativo leva data-ativo="true".
 */
export function Lente({ alvo, curva = true }: { alvo: string; curva?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useVidro(ref, 'lente', curva)
  useLayoutEffect(() => {
    const el = ref.current
    const pai = el?.parentElement
    if (!el || !pai) return
    let volta = 0
    const ir = (animar: boolean) => {
      const a = pai.querySelector<HTMLElement>('[data-ativo="true"]')
      if (!a) {
        el.style.opacity = '0'
        return
      }
      const primeira = !el.dataset.pronta
      el.classList.toggle('lente-anda', animar && !primeira)
      if (animar && !primeira) {
        clearTimeout(volta)
        volta = window.setTimeout(() => el.classList.remove('lente-anda'), 260)
      }
      if (primeira || !animar) el.style.transitionDuration = '0s'
      el.style.opacity = '1'
      el.style.width = `${a.offsetWidth}px`
      el.style.height = `${a.offsetHeight}px`
      el.style.translate = `${a.offsetLeft}px ${a.offsetTop}px`
      if (primeira || !animar) {
        void el.offsetWidth
        el.style.transitionDuration = ''
      }
      el.dataset.pronta = '1'
    }
    ir(true)
    let mudou = false
    const ro = new ResizeObserver(() => {
      // a primeira chamada vem logo ao observar e cortaria a animação
      if (mudou) ir(false)
      mudou = true
    })
    ro.observe(pai)
    return () => {
      ro.disconnect()
      clearTimeout(volta)
    }
  }, [alvo])
  return <span ref={ref} aria-hidden className="lente" />
}
