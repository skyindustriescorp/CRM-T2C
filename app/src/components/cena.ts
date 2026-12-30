import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, IcosahedronGeometry, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PCFSoftShadowMap, PlaneGeometry, Raycaster, Scene, ShadowMaterial, Shape, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { semMovimento } from './movimento'

/**
 * Maquete 3D do funil no Painel: a operação de uma empresa de entregas.
 * Cada etapa é uma construção, ligada à próxima pela estrada; as caixas no pátio são o dinheiro parado ali.
 * Este arquivo só desenha. Quem sabe de funil é o MapaFunil.
 */
export interface Parada {
  id: string
  tipo: string
  /** 0 a 1: quanto dinheiro há nesta etapa, comparada à maior */
  carga: number
}

/* ---------- Cores por tema ---------- */
const TONS = {
  escuro: { massa: '#5b8ba0', massa2: '#3d6b80', lote: '#234b5d', via: '#14303d', traco: '#7fa6b7', detalhe: '#8db6c7', acento: '#62d0ee', caixa: '#c7a57c', caixa2: '#a98860', planta: '#2c6f7b', tronco: '#2c4d5a', verde: '#35b877', vermelho: '#b5525a', pneu: '#0a161d' },
  claro: { massa: '#ffffff', massa2: '#e6eef1', lote: '#f0f5f7', via: '#c9d8de', traco: '#ffffff', detalhe: '#a9c0ca', acento: '#0b7ea4', caixa: '#dcbf97', caixa2: '#c8a679', planta: '#8fbcbd', tronco: '#a9b8bd', verde: '#2fae6b', vermelho: '#cf6a70', pneu: '#33474f' },
} as const
type Tom = keyof (typeof TONS)['escuro'] | 'janela' | 'farol'

const mats = Object.fromEntries((Object.keys(TONS.escuro) as (keyof (typeof TONS)['escuro'])[]).map((k) => [k, new MeshStandardMaterial({ roughness: k === 'acento' ? 0.45 : 0.85, metalness: 0 })])) as Record<Tom, MeshStandardMaterial>
mats.janela = new MeshStandardMaterial({ roughness: 0.3 })
mats.farol = new MeshStandardMaterial({ roughness: 0.4 })

/* ---------- Peças ---------- */
/** Junta as peças da mesma cor numa malha só, para a placa de vídeo trabalhar pouco. */
class Peca {
  private porTom = new Map<Tom, BufferGeometry[]>()
  geo(tom: Tom, g: BufferGeometry, x = 0, y = 0, z = 0, giro = 0) {
    const s = g.index ? g.toNonIndexed() : g
    s.deleteAttribute('uv')
    s.applyMatrix4(new Matrix4().makeRotationY(giro).setPosition(x, y, z))
    this.porTom.set(tom, [...(this.porTom.get(tom) ?? []), s])
    return this
  }
  /** Bloco de cantos macios. x, z = centro; y = base. */
  b(tom: Tom, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.07) {
    const raio = Math.min(r, w / 2.01, h / 2.01, d / 2.01)
    return this.geo(tom, raio < 0.02 ? new BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, raio), x, y + h / 2, z)
  }
  /** Cilindro em pé. */
  c(tom: Tom, x: number, y: number, z: number, r: number, h: number, lados = 16) {
    return this.geo(tom, new CylinderGeometry(r, r, h, lados), x, y + h / 2, z)
  }
  /** Telhado de duas águas, com a cumeeira no eixo z. */
  telhado(tom: Tom, x: number, y: number, z: number, w: number, h: number, d: number) {
    const f = new Shape([new Vector2(-w / 2, 0), new Vector2(w / 2, 0), new Vector2(0, h)])
    const g = new ExtrudeGeometry(f, { depth: d, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 })
    g.translate(0, 0, -d / 2)
    return this.geo(tom, g, x, y, z)
  }
  arvore(x: number, z: number, t = 1) {
    this.c('tronco', x, 0, z, 0.06 * t, 0.5 * t, 8)
    const copa = new IcosahedronGeometry(0.46 * t, 3)
    copa.scale(1, 1.25, 1)
    return this.geo('planta', copa, x, 0.92 * t, z)
  }
  montar(sombra = true) {
    const g = new Group()
    this.porTom.forEach((l, tom) => {
      const m = new Mesh(mergeGeometries(l), mats[tom])
      m.castShadow = sombra && tom !== 'farol'
      m.receiveShadow = true
      g.add(m)
    })
    return g
  }
}

/** Quadrado de cantos contínuos (squircle), deitado no chão. */
function squircle(lado: number, altura: number) {
  const f = new Shape()
  const n = 4.6
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    const x = (Math.sign(c) * Math.abs(c) ** (2 / n) * lado) / 2, y = (Math.sign(s) * Math.abs(s) ** (2 / n) * lado) / 2
    if (i) f.lineTo(x, y)
    else f.moveTo(x, y)
  }
  const g = new ExtrudeGeometry(f, { depth: altura, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 })
  g.rotateX(-Math.PI / 2)
  return g
}

const LOTE = 7.2
/** Do canto da estrada até o centro do lote. */
const RECUO = 4.55
const L = 10.4

type Movel = (t: number) => void

function loja(p: Peca) {
  p.b('massa', 0, 0, 0, 4, 2.1, 3.6).b('massa2', 0, 2.1, 0, 4.2, 0.22, 3.8)
  p.b('janela', 2.0, 0.35, -0.55, 0.08, 1.15, 2.0, 0.02).b('janela', -0.75, 0.35, 1.8, 2.0, 1.15, 0.08, 0.02)
  for (const z of [-1.2, -0.55, 0.1]) p.b('massa', 2.04, 0.35, z, 0.06, 1.15, 0.05, 0)
  for (const x of [-1.4, -0.75, -0.1]) p.b('massa', x, 0.35, 1.84, 0.05, 1.15, 0.06, 0)
  p.b('detalhe', 1.15, 0, 1.8, 0.8, 1.5, 0.1, 0.02).b('janela', 1.15, 0.15, 1.85, 0.6, 1.25, 0.06, 0.02)
  p.b('acento', 0, 1.62, 2.12, 3.9, 0.1, 0.72, 0.04).b('acento', 2.3, 1.62, -0.4, 0.66, 0.1, 2.7, 0.04)
  p.b('massa', -0.9, 2.32, -0.6, 1.3, 0.42, 1.1).b('detalhe', 0.9, 2.32, 0.6, 0.7, 0.3, 0.7)
  return 2.6
}

function escritorio(p: Peca) {
  p.b('massa2', 0.3, 0, 0.3, 3.7, 0.3, 3.7)
  for (let i = 0; i < 3; i++) {
    p.b('janela', 0.3, 0.3 + i * 0.95, 0.3, 3.3, 0.62, 3.3, 0.03).b('massa', 0.3, 0.92 + i * 0.95, 0.3, 3.62, 0.33, 3.62)
    for (let k = -3; k <= 3; k++) p.b('massa', 0.3 + k * 0.52, 0.3 + i * 0.95, 1.95, 0.08, 0.62, 0.08, 0).b('massa', 1.95, 0.3 + i * 0.95, 0.3 + k * 0.52, 0.08, 0.62, 0.08, 0)
  }
  p.b('massa2', -1.35, 0, -1.35, 1.3, 4.3, 1.3).b('acento', -0.67, 3.35, -1.35, 0.06, 0.6, 0.9, 0.02)
  p.b('detalhe', 0.7, 3.15, 0.2, 1.2, 0.35, 0.9).c('detalhe', -1.35, 4.3, -1.35, 0.03, 0.9, 6)
  p.b('acento', 2.25, 0.95, 0.9, 0.7, 0.1, 1.3, 0.04)
  return 4.1
}

function galpao(p: Peca) {
  p.b('massa', 0, 0, 0, 4.4, 2.3, 4.6)
  p.b('massa2', 0, 2.3, 0, 4.5, 0.18, 4.7)
  for (let i = 0; i < 3; i++) p.b('acento', -0.2, 2.5, -1.45 + i * 1.45, 3.1, 0.07, 0.95, 0.02).b('detalhe', -0.2, 2.46, -1.45 + i * 1.45, 3.22, 0.05, 1.07, 0.02)
  for (const z of [-1.45, 0, 1.45]) p.b('detalhe', 2.22, 0.28, z, 0.08, 1.35, 1.1, 0.02).b('pneu', 2.25, 0.05, z, 0.2, 0.2, 1.1, 0.03).b('janela', 2.28, 1.72, z, 0.04, 0.12, 0.7, 0)
  p.b('janela', -0.2, 1.5, 2.31, 3.2, 0.36, 0.05, 0.01).b('detalhe', -1.2, 0, 2.31, 0.7, 1.15, 0.06, 0.02)
  return 2.8
}

function esteira(p: Peca) {
  p.b('massa', -1.1, 0, -0.3, 2.2, 1.9, 4).b('massa2', -1.1, 1.9, -0.3, 2.4, 0.2, 4.2)
  p.b('janela', -0.6, 0.8, 1.72, 0.9, 0.6, 0.05, 0.01).b('pneu', 0.02, 0.35, -1.5, 0.06, 0.85, 1.0, 0.02).b('pneu', 0.02, 0.35, 0.8, 0.06, 0.85, 1.0, 0.02)
  // a esteira sai do prédio, faz a volta e entra de novo
  p.b('detalhe', 1.05, 0.38, -1.5, 2.2, 0.16, 0.8, 0.05).b('detalhe', 1.05, 0.38, 0.8, 2.2, 0.16, 0.8, 0.05).b('detalhe', 2.2, 0.38, -0.35, 0.8, 0.16, 3.1, 0.05)
  p.b('pneu', 1.05, 0.52, -1.5, 2.1, 0.05, 0.62, 0).b('pneu', 1.05, 0.52, 0.8, 2.1, 0.05, 0.62, 0).b('pneu', 2.2, 0.525, -0.35, 0.62, 0.05, 2.9, 0)
  for (const [x, z] of [[0.6, -1.5], [2.2, -1.5], [2.2, 0.8], [0.6, 0.8], [2.2, -0.35]]) p.b('massa2', x, 0, z, 0.14, 0.4, 0.5, 0.02)
  // leitor por onde as caixas passam
  p.b('massa', 1.72, 0, -0.35, 0.14, 1.5, 0.3, 0.04).b('massa', 2.68, 0, -0.35, 0.14, 1.5, 0.3, 0.04).b('massa', 2.2, 1.4, -0.35, 1.1, 0.2, 0.34, 0.05).b('acento', 2.2, 1.36, -0.35, 0.8, 0.05, 0.12, 0.01)
  return 2.3
}
function caixasNaEsteira(g: Group): Movel {
  const caminho = new Trilho([[-0.3, -1.5], [2.2, -1.5], [2.2, 0.8], [-0.3, 0.8]], 0.4)
  const l = Array.from({ length: 6 }, (_, i) => {
    const m = new Peca().b(i % 2 ? 'caixa' : 'caixa2', 0, 0, 0, 0.42, 0.34, 0.42, 0.03).montar()
    g.add(m)
    return m
  })
  return (t) =>
    l.forEach((m, i) => {
      const s = (t * 0.55 + (i * caminho.total) / l.length) % caminho.total
      const q = caminho.em(s)
      m.position.set(q.x, 0.57, q.z)
      m.rotation.y = q.giro
    })
}

function casas(p: Peca) {
  const casa = (x: number, z: number, w: number, d: number, h: number, telha: Tom) => {
    p.b('massa', x, 0, z, w, h, d).telhado(telha, x, h, z, w + 0.24, w * 0.42, d + 0.2)
    p.b('janela', x + w / 2, 0.45, z - d * 0.2, 0.05, 0.42, 0.42, 0.01).b('detalhe', x + w / 2, 0, z + d * 0.24, 0.05, 0.85, 0.42, 0.01)
    p.b('janela', x - w * 0.18, 0.45, z + d / 2, 0.42, 0.42, 0.05, 0.01).b('janela', x + w * 0.22, 0.45, z + d / 2, 0.42, 0.42, 0.05, 0.01)
  }
  casa(-1.1, -1.2, 1.9, 2, 1.35, 'verde')
  casa(1.5, -1.0, 1.7, 1.8, 1.1, 'massa2')
  casa(-1.0, 1.5, 1.8, 1.6, 1.1, 'massa2')
  p.arvore(0.35, -2.2, 0.9).arvore(0.3, 0.9, 0.8).arvore(2.7, 0.7, 0.9)
  return 2.4
}

function patio(p: Peca) {
  const cont = (x: number, y: number, z: number, tom: Tom, gira = false) => {
    const [w, d] = gira ? [1, 2.5] : [2.5, 1]
    p.b(tom, x, y, z, w, 0.95, d, 0.04)
    for (let i = -3; i <= 3; i++) p.b(tom, x + (gira ? 0.5 : i * 0.34), y + 0.08, z + (gira ? i * 0.34 : 0.5), gira ? 0.06 : 0.1, 0.78, gira ? 0.1 : 0.06, 0)
  }
  cont(-1, 0, -1.4, 'massa2')
  cont(-1, 0.96, -1.4, 'vermelho')
  cont(-1, 0, -0.2, 'detalhe')
  cont(1.4, 0, -0.9, 'massa2', true)
  p.b('massa', -1.3, 0, 1.6, 1.5, 1.3, 1.2).b('massa2', -1.3, 1.3, 1.6, 1.65, 0.14, 1.35).b('janela', -0.53, 0.5, 1.6, 0.05, 0.45, 0.6, 0.01)
  return 2.1
}

/** Pilha de caixas na frente do lote. A quantidade mostra quanto dinheiro está parado na etapa. */
function pilha(p: Peca, carga: number) {
  const n = carga > 0 ? Math.max(1, Math.round(carga * 18)) : 0
  let i = 0
  for (let y = 0; y < 3 && i < n; y++)
    for (let k = 0; k < 8 - y && i < n; k++, i++) p.b((k * 7 + y * 3) % 3 ? 'caixa' : 'caixa2', -2.75 + k * 0.62 + y * 0.31, 0.12 + y * 0.5, 2.55 + ((k * 5) % 3) * 0.03, 0.54, 0.48, 0.54, 0.03)
}

/* ---------- Trilho: caminho de linhas retas com curvas nos cantos ---------- */
class Trilho {
  pts: Vector3[] = []
  s: number[] = [0]
  constructor(cantos: [number, number][], raio: number) {
    cantos.forEach(([x, z], i) => {
      const a = cantos[i - 1], b = cantos[i + 1]
      const dobra = a && b && Math.abs((x - a[0]) * (b[1] - z) - (z - a[1]) * (b[0] - x)) > 0.01
      if (!dobra) return void this.pts.push(new Vector3(x, 0, z))
      const da = Math.hypot(x - a[0], z - a[1]), db = Math.hypot(b[0] - x, b[1] - z)
      const p0 = [x + ((a[0] - x) / da) * raio, z + ((a[1] - z) / da) * raio], p1 = [x + ((b[0] - x) / db) * raio, z + ((b[1] - z) / db) * raio]
      const cx = p0[0] + p1[0] - x, cz = p0[1] + p1[1] - z
      for (let k = 0; k <= 14; k++) {
        const t = (k / 14) * (Math.PI / 2), c = Math.cos(t), s = Math.sin(t)
        this.pts.push(new Vector3(cx + (p0[0] - cx) * c + (p1[0] - cx) * s, 0, cz + (p0[1] - cz) * c + (p1[1] - cz) * s))
      }
    })
    for (let i = 1; i < this.pts.length; i++) this.s.push(this.s[i - 1] + this.pts[i].distanceTo(this.pts[i - 1]))
  }
  get total() {
    return this.s[this.s.length - 1]
  }
  em(d: number) {
    const s = Math.min(this.total, Math.max(0, d))
    let i = 1
    while (i < this.s.length - 1 && this.s[i] < s) i++
    const a = this.pts[i - 1], b = this.pts[i]
    const t = (s - this.s[i - 1]) / (this.s[i] - this.s[i - 1] || 1)
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, giro: Math.atan2(b.x - a.x, b.z - a.z) }
  }
  /** Distância até o ponto do trilho mais perto de (x, z). */
  perto(x: number, z: number) {
    let m = 0
    this.pts.forEach((p, i) => {
      if (Math.hypot(p.x - x, p.z - z) < Math.hypot(this.pts[m].x - x, this.pts[m].z - z)) m = i
    })
    return this.s[m]
  }
  fita(largura: number, y: number) {
    const v: number[] = []
    const lado = this.pts.map((p, i) => {
      const a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(this.pts.length - 1, i + 1)]
      const d = new Vector3().subVectors(b, a).normalize()
      const nx = (-d.z * largura) / 2, nz = (d.x * largura) / 2
      return [p.x + nx, p.z + nz, p.x - nx, p.z - nz]
    })
    for (let i = 1; i < lado.length; i++) {
      const [ax, az, bx, bz] = lado[i - 1], [cx, cz, dx, dz] = lado[i]
      v.push(ax, y, az, cx, y, cz, bx, y, bz, cx, y, cz, dx, y, dz, bx, y, bz)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
    g.computeVertexNormals()
    // garante que a face olha para cima
    if (g.getAttribute('normal').getY(0) < 0) {
      for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k], v[i + 3 + k]]
      g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3))
      g.computeVertexNormals()
    }
    return g
  }
}

/* ---------- Caminhões ---------- */
const luzFarol = new MeshBasicMaterial({ transparent: true, depthWrite: false })
function facho() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 60, 2, 32, 52, 50)
  g.addColorStop(0, 'rgba(255,240,205,.75)')
  g.addColorStop(1, 'rgba(255,240,205,0)')
  x.fillStyle = g
  x.beginPath()
  x.moveTo(24, 64)
  x.lineTo(2, 0)
  x.lineTo(62, 0)
  x.lineTo(40, 64)
  x.fill()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
const rodas = (p: Peca, zs: number[], x = 0.36) =>
  zs.forEach((z) => {
    for (const l of [-x, x]) {
      const g = new CylinderGeometry(0.16, 0.16, 0.14, 16)
      g.rotateZ(Math.PI / 2)
      p.geo('pneu', g, l, 0.16, z)
    }
  })
function comFarol(g: Group, z: number) {
  const f = new Mesh(new PlaneGeometry(1.5, 2.2), luzFarol)
  f.rotation.set(-Math.PI / 2, 0, Math.PI)
  f.position.set(0, 0.075, z + 1.1)
  f.renderOrder = 2
  g.add(f)
  return g
}
function cavalo() {
  const p = new Peca()
  p.b('massa2', 0, 0.2, -0.1, 0.62, 0.16, 1.25, 0.03).b('acento', 0, 0.3, 0.26, 0.86, 0.95, 0.68, 0.14).b('janela', 0, 0.78, 0.6, 0.72, 0.3, 0.05, 0.02).b('detalhe', 0, 0.24, 0.62, 0.8, 0.14, 0.08, 0.02)
  p.b('farol', -0.28, 0.32, 0.64, 0.14, 0.08, 0.05, 0.01).b('farol', 0.28, 0.32, 0.64, 0.14, 0.08, 0.05, 0.01)
  rodas(p, [0.34, -0.45])
  return comFarol(p.montar(), 0.6)
}
function carreta() {
  const p = new Peca()
  p.b('massa', 0, 0.36, 0, 0.9, 1.08, 2.6, 0.07).b('acento', 0, 0.62, 0, 0.92, 0.1, 2.5, 0.01).b('massa2', 0, 0.24, 0, 0.6, 0.14, 2.3, 0.02)
  rodas(p, [-0.62, -0.98])
  return p.montar()
}
function van() {
  const p = new Peca()
  p.b('massa', 0, 0.2, -0.12, 0.72, 0.78, 1.3, 0.12).b('acento', 0, 0.2, 0.58, 0.7, 0.42, 0.4, 0.08).b('janela', 0, 0.62, 0.52, 0.6, 0.28, 0.12, 0.03).b('farol', -0.22, 0.34, 0.78, 0.12, 0.08, 0.04, 0.01).b('farol', 0.22, 0.34, 0.78, 0.12, 0.08, 0.04, 0.01)
  rodas(p, [0.42, -0.46], 0.3)
  return comFarol(p.montar(), 0.75)
}

/* ---------- Cena ---------- */
const DIR = new Vector3(1, 0.86, 1).normalize()
export interface Rotulo {
  el: HTMLElement
  i: number
}

class Cena {
  tela = document.createElement('canvas')
  ok = true
  private r!: WebGLRenderer
  private cena = new Scene()
  private cam = new OrthographicCamera(-1, 1, 1, -1, 0.1, 300)
  private sol = new DirectionalLight('#ffffff', 2.4)
  private ceu = new HemisphereLight('#ffffff', '#88a', 1.2)
  private chao = new Mesh(new PlaneGeometry(260, 260), new ShadowMaterial({ opacity: 0.3 }))
  private mundo = new Group()
  private lotes: { g: Group; topo: Vector3; alvo: Mesh; anel: Mesh; sobe: number; nasce: number }[] = []
  private moveis: Movel[] = []
  private assinatura = ''
  private centro = new Vector3()
  private limites = { x0: 0, x1: 1, y0: 0, y1: 1 }
  private raio = new Raycaster()
  private quadro = 0
  private inicio = 0
  private parada = false
  private lentos = 0
  private escala = 1
  private olhar = { x: 0, y: 0, ax: 0, ay: 0 }
  private caixa: HTMLElement | null = null
  private rotulos: Rotulo[] = []
  private tema: 'claro' | 'escuro' | '' = ''
  private visivel = true
  foco = -1

  constructor() {
    this.tela.setAttribute('aria-hidden', 'true')
    this.tela.className = 'maquete-tela'
    try {
      this.r = new WebGLRenderer({ canvas: this.tela, alpha: true, antialias: true, powerPreference: 'high-performance' })
    } catch {
      this.ok = false
    }
    if (this.ok) {
      this.r.shadowMap.enabled = true
      this.r.shadowMap.type = PCFSoftShadowMap
      this.tela.addEventListener('webglcontextlost', (e) => {
        e.preventDefault()
        cancelAnimationFrame(this.quadro)
      })
      this.tela.addEventListener('webglcontextrestored', () => this.pedir())
    }
    this.chao.rotation.x = -Math.PI / 2
    this.chao.receiveShadow = true
    this.sol.castShadow = true
    this.sol.shadow.mapSize.set(2048, 2048)
    this.sol.shadow.radius = 5
    this.sol.shadow.bias = -0.0004
    this.sol.shadow.normalBias = 0.05
    this.cena.add(this.chao, this.sol, this.sol.target, this.ceu, this.mundo)
  }

  private pintarTema() {
    const t = document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro'
    if (t === this.tema) return
    this.tema = t
    for (const [k, c] of Object.entries(TONS[t])) mats[k as Tom].color.set(c)
    const noite = t === 'escuro'
    mats.janela.color.set(noite ? '#ffd9a3' : '#9cc6d6')
    mats.janela.emissive.set(noite ? '#ffc47a' : '#000000')
    mats.janela.emissiveIntensity = noite ? 0.75 : 0
    mats.farol.color.set('#fff3d6')
    mats.farol.emissive.set('#ffe9bd')
    mats.farol.emissiveIntensity = noite ? 1.4 : 0.2
    mats.acento.emissive.set(noite ? '#1b8fb0' : '#000000')
    mats.acento.emissiveIntensity = noite ? 0.35 : 0
    luzFarol.map ??= facho()
    luzFarol.opacity = noite ? 0.5 : 0
    this.sol.color = new Color(noite ? '#cfeeff' : '#fff6ea')
    this.sol.intensity = noite ? 2.1 : 2.3
    this.ceu.color.set(noite ? '#8fd2ea' : '#ffffff')
    this.ceu.groundColor.set(noite ? '#0b2a38' : '#c9dbe3')
    this.ceu.intensity = noite ? 1.35 : 1.75
    ;(this.chao.material as ShadowMaterial).opacity = noite ? 0.42 : 0.16
  }

  /** Monta o terreno. Refaz só quando as etapas, os valores ou o formato da tela mudam. */
  montar(paradas: Parada[], emPe: boolean) {
    const ass = JSON.stringify([paradas.map((p) => [p.id, p.tipo, Math.round(p.carga * 18)]), emPe])
    if (ass === this.assinatura) return
    const novo = !this.assinatura
    this.assinatura = ass
    this.mundo.traverse((o) => (o as Mesh).geometry?.dispose())
    this.mundo.clear()
    this.lotes = []
    this.moveis = []
    this.inicio = novo ? performance.now() : 0

    const abertas = paradas.filter((p) => p.tipo !== 'perdido')
    const perdida = paradas.find((p) => p.tipo === 'perdido')
    const [d1, d2] = emPe ? [[1, 0], [0, 1]] : [[1, 0], [0, -1]]
    const pos: [number, number][] = []
    abertas.forEach((_, i) => {
      const a = pos[i - 1], d = i % 2 ? d1 : d2
      pos.push(a ? [a[0] + d[0] * L, a[1] + d[1] * L] : [0, 0])
    })
    const n = abertas.length
    // a rota principal chega e sai um pouco além da primeira e da última parada
    const ent = d2, sai = n > 1 && (n - 1) % 2 ? d1 : d2
    const fim = pos[n - 1]
    const rota: [number, number][] = [[-ent[0] * 5.2, -ent[1] * 5.2], ...pos]
    if (n > 1) rota.push([fim[0] + sai[0] * 0.01, fim[1] + sai[1] * 0.01])
    const principal = new Trilho(rota.slice(0, n + 1), 2)
    const trilhos = [principal]
    let desvio: Trilho | null = null
    if (perdida) {
      // quem não fecha segue reto na última negociação, em vez de virar para a entrega
      const temGanho = abertas[n - 1]?.tipo === 'ganho'
      const de = temGanho && n > 1 ? pos[n - 2] : fim
      const vem = temGanho ? (n > 2 ? ((n - 2) % 2 ? d1 : d2) : d2) : sai
      const p: [number, number] = [de[0] + vem[0] * L, de[1] + vem[1] * L]
      pos.push(p)
      desvio = new Trilho([[de[0] - vem[0] * 2.4, de[1] - vem[1] * 2.4], p], 2)
      trilhos.push(desvio)
    }
    const ordem = perdida ? [...abertas, perdida] : abertas

    const via = new Peca()
    trilhos.forEach((t, i) => {
      via.geo('via', t.fita(1.7, 0.04 - i * 0.008))
      for (let s = 0.6; s < t.total - 0.6; s += 1.1) {
        const q = t.em(s)
        via.geo('traco', new BoxGeometry(0.07, 0.012, 0.42), q.x, 0.052 - i * 0.004, q.z, q.giro)
      }
    })
    const chaoVia = via.montar(false)
    this.mundo.add(chaoVia)

    const ultimaAberta = abertas.filter((p) => p.tipo === 'aberta').length - 1
    ordem.forEach((e, i) => {
      const [x, z] = pos[i]
      const g = new Group()
      g.position.set(x - RECUO, 0, z - RECUO)
      const lote = new Peca().geo('lote', squircle(LOTE, 0.06))
      const p = new Peca()
      const predio = new Group()
      predio.position.set(-0.75, 0.1, -0.85)
      let alto: number
      if (e.tipo === 'ganho') alto = casas(p)
      else if (e.tipo === 'perdido') alto = patio(p)
      else if (i === 0) alto = loja(p)
      else if (i === ultimaAberta) alto = galpao(p)
      else if (i % 2) {
        alto = esteira(p)
        this.moveis.push(caixasNaEsteira(predio))
      } else alto = escritorio(p)
      predio.add(p.montar())
      pilha(lote, e.carga)
      if (e.tipo === 'aberta' && i === ultimaAberta && i > 0) {
        // carreta encostada na doca
        const c = carreta()
        c.rotation.y = Math.PI / 2
        c.position.set(2.75, 0.1, -0.85)
        g.add(c)
      }
      lote.arvore(-3, 1.55, 0.8).arvore(3, 2.7, 0.95)
      if (i % 2) lote.arvore(2.2, 3.1, 0.7)
      g.add(lote.montar(), predio)
      // brilho em volta do lote quando está em foco
      const anel = new Mesh(squircle(LOTE + 0.5, 0.01), new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
      anel.position.y = 0.02
      const alvo = new Mesh(new BoxGeometry(LOTE, alto + 0.6, LOTE), new MeshBasicMaterial({ visible: false }))
      alvo.position.y = alto / 2
      alvo.userData.i = i
      g.add(anel, alvo)
      this.mundo.add(g)
      this.lotes.push({ g, topo: new Vector3(x - RECUO - 0.75, alto + 0.75, z - RECUO - 0.85), alvo, anel, sobe: 0, nasce: i * 90 })
    })

    // árvores soltas em volta, sempre longe da estrada e dos lotes
    const mato = new Peca()
    let sorte = 7
    const rnd = () => (sorte = (sorte * 16807) % 2147483647) / 2147483647
    const xs = pos.map((p) => p[0]), zs = pos.map((p) => p[1])
    for (let k = 0, postas = 0; k < 400 && postas < 34; k++) {
      const x = Math.min(...xs) - 14 + rnd() * (Math.max(...xs) - Math.min(...xs) + 26), z = Math.min(...zs) - 14 + rnd() * (Math.max(...zs) - Math.min(...zs) + 26)
      const noLote = pos.some(([a, b]) => Math.max(Math.abs(x - a + RECUO), Math.abs(z - b + RECUO)) < LOTE / 2 + 0.9)
      const naVia = trilhos.some((t) => t.pts.some((q, j) => {
        const b = t.pts[j + 1]
        if (!b) return false
        const u = Math.min(1, Math.max(0, ((x - q.x) * (b.x - q.x) + (z - q.z) * (b.z - q.z)) / (q.distanceToSquared(b) || 1)))
        return Math.hypot(q.x + (b.x - q.x) * u - x, q.z + (b.z - q.z) * u - z) < 1.7
      }))
      if (noLote || naVia) continue
      mato.arvore(x, z, 0.7 + rnd() * 0.6)
      postas++
    }
    this.mundo.add(mato.montar())

    // frota
    if (n > 1) {
      const freadas = pos.slice(0, n).map(([x, z]) => principal.perto(x, z))
      const qtd = Math.min(4, Math.max(2, n - 1))
      for (let k = 0; k < qtd; k++) this.moveis.push(this.caminhao(principal, k / qtd, freadas))
      if (desvio) this.moveis.push(this.furgao(desvio))
    }

    // enquadramento: projeta os cantos dos lotes no plano da câmera
    const dir = new Vector3(1, 0, -1).normalize(), cima = new Vector3().crossVectors(DIR, dir)
    const lim = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 }
    this.lotes.forEach(({ g, topo }) => {
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const v = new Vector3(g.position.x + (a * LOTE) / 2, 0, g.position.z + (b * LOTE) / 2)
        lim.x0 = Math.min(lim.x0, v.dot(dir))
        lim.x1 = Math.max(lim.x1, v.dot(dir))
        lim.y0 = Math.min(lim.y0, v.dot(cima))
      }
      lim.y1 = Math.max(lim.y1, topo.dot(cima))
    })
    // a estrada passa na frente dos lotes de baixo
    lim.y0 = Math.min(lim.y0, ...pos.map(([x, z]) => new Vector3(x, 0, z).dot(cima) - 1))
    this.limites = lim
    this.centro.copy(dir).multiplyScalar((lim.x0 + lim.x1) / 2).addScaledVector(cima, (lim.y0 + lim.y1) / 2)
    const meio = Math.max(lim.x1 - lim.x0, lim.y1 - lim.y0) * 0.75 + 8
    this.sol.position.copy(this.centro).add(new Vector3(-16, 40, 22))
    this.sol.target.position.copy(this.centro)
    Object.assign(this.sol.shadow.camera, { left: -meio, right: meio, top: meio, bottom: -meio, near: 1, far: 120 })
    this.sol.shadow.camera.updateProjectionMatrix()
    this.enquadrar()
  }

  private caminhao(t: Trilho, fase: number, freadas: number[]): Movel {
    const c = cavalo(), r = carreta()
    this.mundo.add(c, r)
    // relógio próprio: anda mais devagar perto de cada parada
    const N = 240, tempo = [0]
    for (let i = 1; i <= N; i++) {
      const s = (i / N) * t.total
      const perto = Math.min(...freadas.map((f) => Math.abs(f - s)))
      tempo.push(tempo[i - 1] + t.total / N / (0.75 + 1.9 * Math.min(1, perto / 3.5)))
    }
    const volta = tempo[N]
    return (seg) => {
      const x = (seg + fase * volta) % volta
      let a = 0, b = N
      while (b - a > 1) {
        const m = (a + b) >> 1
        if (tempo[m] <= x) a = m
        else b = m
      }
      const s = ((a + (x - tempo[a]) / (tempo[b] - tempo[a])) / N) * t.total
      const q = t.em(s), tr = t.em(s - 3.2), fr = t.em(s - 0.7)
      // some nas pontas, para não aparecer do nada
      const v = Math.min(1, (s - 3.4) / 1.4, (t.total - s) / 1.4)
      c.visible = r.visible = v > 0.02
      c.scale.setScalar(Math.max(0.01, v))
      r.scale.setScalar(Math.max(0.01, v))
      c.position.set(q.x, 0.05, q.z)
      c.rotation.y = q.giro
      r.position.set((tr.x + fr.x) / 2, 0.05, (tr.z + fr.z) / 2)
      r.rotation.y = Math.atan2(fr.x - tr.x, fr.z - tr.z)
    }
  }
  private furgao(t: Trilho): Movel {
    const v = van()
    this.mundo.add(v)
    return (seg) => {
      const s = (seg * 1.5) % (t.total * 2.4)
      const q = t.em(s)
      const e = Math.min(1, s / 1.2, (t.total - s) / 1.2)
      v.visible = e > 0.02
      v.scale.setScalar(Math.max(0.01, e))
      v.position.set(q.x, 0.05, q.z)
      v.rotation.y = q.giro
    }
  }

  prender(caixa: HTMLElement, rotulos: Rotulo[]) {
    this.caixa = caixa
    this.rotulos = rotulos
    if (this.ok && this.tela.parentElement !== caixa) caixa.prepend(this.tela)
    this.enquadrar()
    this.pedir()
  }
  soltar() {
    cancelAnimationFrame(this.quadro)
    this.quadro = 0
    this.tela.remove()
    this.caixa = null
    this.foco = -1
  }

  enquadrar() {
    const c = this.caixa
    if (!c) return
    const W = this.ok ? this.tela.clientWidth : c.clientWidth, H = this.ok ? this.tela.clientHeight : c.clientHeight
    if (!W || !H) return
    const ox = this.ok ? this.tela.offsetLeft : 0, oy = this.ok ? this.tela.offsetTop : 0
    if (this.ok) {
      this.r.setPixelRatio(Math.min(devicePixelRatio, 2) * this.escala)
      this.r.setSize(W, H, false)
    }
    const l = this.limites, topo = 50 // espaço dos rótulos acima dos prédios
    const w = c.clientWidth, h = c.clientHeight - topo
    const k = Math.max((l.x1 - l.x0) / w, (l.y1 - l.y0) / h)
    // centro da área útil dentro da tela, em unidades da cena
    const cx = -ox + w / 2, cy = -oy + topo + h / 2
    Object.assign(this.cam, { left: -cx * k, right: (W - cx) * k, top: cy * k, bottom: -(H - cy) * k })
    this.cam.updateProjectionMatrix()
    this.pedir()
  }

  apontar(e: PointerEvent | null) {
    const c = this.caixa
    if (!c || !e) {
      this.olhar.ax = this.olhar.ay = 0
      return this.focar(-1)
    }
    const r = c.getBoundingClientRect()
    this.olhar.ax = (e.clientX - r.left) / r.width - 0.5
    this.olhar.ay = (e.clientY - r.top) / r.height - 0.5
    const t = this.ok ? this.tela.getBoundingClientRect() : r
    this.raio.setFromCamera(new Vector2(((e.clientX - t.left) / t.width) * 2 - 1, 1 - ((e.clientY - t.top) / t.height) * 2), this.cam)
    const [x] = this.raio.intersectObjects(this.lotes.map((l) => l.alvo))
    this.focar(x ? x.object.userData.i : -1)
  }
  focar(i: number) {
    if (i === this.foco) return
    this.foco = i
    this.rotulos.forEach((r) => (r.el.dataset.foco = String(r.i === i)))
    if (this.caixa) this.caixa.style.cursor = i < 0 ? '' : 'pointer'
    if (this.parada) this.pedir()
  }
  ver(v: boolean) {
    this.visivel = v
    if (v) this.pedir()
  }

  /** Liga a animação ou, com movimento reduzido ou sem placa de vídeo, desenha um quadro só. */
  pedir() {
    if (!this.caixa || this.quadro) return
    if (semMovimento()) this.parada = true
    let antes = 0
    const passo = (agora: number) => {
      this.quadro = 0
      if (!this.caixa) return
      const parado = this.parada
      if (!parado) this.quadro = requestAnimationFrame(passo)
      if (!parado && (document.hidden || !this.visivel || document.querySelector('[aria-modal]'))) return void (antes = 0)
      const dt = antes ? agora - antes : 16
      antes = agora
      this.desenhar(agora, parado)
      if (parado) return
      this.lentos = dt > 40 ? this.lentos + 1 : Math.max(0, this.lentos - 0.5)
      if (this.lentos > 14) {
        this.lentos = 0
        if (this.escala > 0.6) {
          this.escala = 0.55
          this.sol.shadow.mapSize.set(1024, 1024)
          this.sol.shadow.map?.dispose()
          this.sol.shadow.map = null
        } else {
          // Nem assim: vira uma foto, nítida.
          this.parada = true
          this.escala = 1
          cancelAnimationFrame(this.quadro)
          this.quadro = 0
        }
        this.enquadrar()
      }
    }
    this.quadro = requestAnimationFrame(passo)
  }

  private desenhar(agora: number, parado: boolean) {
    this.pintarTema()
    const o = this.olhar, k = parado ? 1 : 0.06
    o.x += ((parado ? 0 : o.ax) - o.x) * k
    o.y += ((parado ? 0 : o.ay) - o.y) * k
    // o mouse gira a maquete de leve
    const ang = Math.PI / 4 + o.x * -0.16, sobe = Math.asin(DIR.y) + o.y * 0.09
    this.cam.position.set(Math.sin(ang) * Math.cos(sobe), Math.sin(sobe), Math.cos(ang) * Math.cos(sobe)).multiplyScalar(110).add(this.centro)
    this.cam.lookAt(this.centro)
    const seg = parado ? 21 : agora / 1000
    this.moveis.forEach((m) => m(seg))
    this.lotes.forEach((l, i) => {
      const t = parado || !this.inicio ? 1 : Math.min(1, Math.max(0, (agora - this.inicio - l.nasce) / 700))
      const e = 1 - (1 - t) ** 4
      l.sobe += ((i === this.foco ? 1 : 0) - l.sobe) * (parado ? 1 : 0.16)
      l.g.scale.set(1, Math.max(0.001, e), 1)
      l.g.position.y = l.sobe * 0.32
      const a = l.anel.material as MeshBasicMaterial
      a.color.copy(mats.acento.color)
      a.opacity = l.sobe * 0.55
      l.anel.position.y = 0.02 - l.sobe * 0.32
    })
    this.cam.updateMatrixWorld()
    if (this.ok) this.r.render(this.cena, this.cam)
    const c = this.caixa!
    const W = this.ok ? this.tela.clientWidth : c.clientWidth, H = this.ok ? this.tela.clientHeight : c.clientHeight
    const ox = this.ok ? this.tela.offsetLeft : 0, oy = this.ok ? this.tela.offsetTop : 0
    this.rotulos.forEach(({ el, i }) => {
      const l = this.lotes[i]
      if (!l) return
      const v = l.topo.clone()
      v.y += l.sobe * 0.32
      v.project(this.cam)
      const meia = el.offsetWidth / 2
      const x = Math.min(c.clientWidth - meia, Math.max(meia, ((v.x + 1) / 2) * W + ox)), y = ((1 - v.y) / 2) * H + oy
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    })
  }
}

let unica: Cena | null = null
/** Uma cena só para o app inteiro: voltar ao Painel não recria nada. */
export const pegarCena = () => (unica ??= new Cena())
