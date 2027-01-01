import type { Celula } from './planilha'

/**
 * Gerador de PDF próprio e pequeno: títulos, resumo, gráfico de barras e tabelas com quebra de página.
 * Usa a letra Helvetica, que todo leitor de PDF já tem, então o arquivo fica leve.
 */
const LARG = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
const LARG_N = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]
const EXTRA: Record<string, number> = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 }

const limpa = (s: string) => [...s.replace(/[\u00a0\u202f]/g, ' ').replace(/−/g, '-').replace(/[\r\n\t]+/g, ' ')].map((c) => (c.charCodeAt(0) < 256 || EXTRA[c] ? c : '')).join('')
function largura(s: string, tam: number, negrito = false) {
  const t = negrito ? LARG_N : LARG
  let w = 0
  for (const c of s) {
    const k = c === '—' ? 1000 : c === '…' ? 1000 : c === '•' ? 350 : c === '·' ? 278 : (t[(c.normalize('NFD').charCodeAt(0) || 32) - 32] ?? 556)
    w += k
  }
  return (w * tam) / 1000
}
function cabe(s: string, max: number, tam: number, negrito = false) {
  if (largura(s, tam, negrito) <= max) return s
  while (s && largura(s + '…', tam, negrito) > max) s = s.slice(0, -1)
  return s.trimEnd() + '…'
}
const cod = (s: string) =>
  [...s]
    .map((c) => {
      const n = EXTRA[c] ?? c.charCodeAt(0)
      return n === 40 || n === 41 || n === 92 ? '\\' + c : n > 126 ? '\\' + n.toString(8).padStart(3, '0') : c
    })
    .join('')

export interface BlocoPdf {
  titulo: string
  nota?: string
  resumo?: [string, string][]
  barras?: { rotulo: string; valor: number; texto: string }[]
  colunas?: { t: string; num?: boolean }[]
  linhas?: Celula[][]
  /** última linha é o total */
  total?: Celula[]
}
export interface DocPdf {
  empresa: string
  titulo: string
  sub: string
  autor: string
  blocos: BlocoPdf[]
  deitado?: boolean
}

type Cor = [number, number, number]
const TINTA: Cor = [0.04, 0.14, 0.19], FRACO: Cor = [0.35, 0.46, 0.52], LINHA: Cor = [0.86, 0.9, 0.92], ACENTO: Cor = [0.04, 0.42, 0.55], CLARO: Cor = [0.95, 0.97, 0.98]

export function criarPdf(doc: DocPdf) {
  const [W, H] = doc.deitado ? [842, 595] : [595, 842]
  const M = 44
  const paginas: string[] = []
  let out = '', y = 0
  const f = (n: number) => n.toFixed(2)
  const cor = (c: Cor) => `${c.map((x) => x.toFixed(3)).join(' ')} rg `
  const texto = (s: string, x: number, yy: number, tam: number, o: { n?: boolean; c?: Cor; dir?: boolean; max?: number } = {}) => {
    let t = limpa(s)
    if (o.max) t = cabe(t, o.max, tam, o.n)
    const xx = o.dir ? x - largura(t, tam, o.n) : x
    out += `BT ${cor(o.c ?? TINTA)}/${o.n ? 'B' : 'R'} ${tam} Tf ${f(xx)} ${f(H - yy)} Td (${cod(t)}) Tj ET\n`
  }
  const caixa = (x: number, yy: number, w: number, h: number, c: Cor, r = 0) => {
    if (w <= 0 || h <= 0) return
    const k = Math.min(r, w / 2, h / 2)
    if (!k) return void (out += `${cor(c)}${f(x)} ${f(H - yy - h)} ${f(w)} ${f(h)} re f\n`)
    const a = x, b = x + w, d = H - yy - h, e = H - yy, q = k * 0.3 // alça curta: canto contínuo
    out += `${cor(c)}${f(a + k)} ${f(d)} m ${f(b - k)} ${f(d)} l ${f(b - q)} ${f(d)} ${f(b)} ${f(d + q)} ${f(b)} ${f(d + k)} c ${f(b)} ${f(e - k)} l ${f(b)} ${f(e - q)} ${f(b - q)} ${f(e)} ${f(b - k)} ${f(e)} c ${f(a + k)} ${f(e)} l ${f(a + q)} ${f(e)} ${f(a)} ${f(e - q)} ${f(a)} ${f(e - k)} c ${f(a)} ${f(d + k)} l ${f(a)} ${f(d + q)} ${f(a + q)} ${f(d)} ${f(a + k)} ${f(d)} c f\n`
  }
  const nova = () => {
    if (out) paginas.push(out)
    out = ''
    y = M
    if (!paginas.length) {
      texto(doc.empresa, M, y + 4, 9.5, { c: ACENTO, n: true })
      texto(new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }), W - M, y + 4, 9.5, { c: FRACO, dir: true })
      texto(doc.titulo, M, y + 40, 25, { n: true, max: W - 2 * M })
      texto(doc.sub, M, y + 59, 10, { c: FRACO, max: W - 2 * M })
      y += 92
    } else {
      texto(`${doc.empresa} · ${doc.titulo}`, M, y, 8.5, { c: FRACO })
      y += 26
    }
  }
  const pe = H - M - 14
  const garantir = (h: number) => {
    if (y + h > pe) nova()
  }
  nova()

  for (const b of doc.blocos) {
    garantir(b.resumo ? 84 : b.barras ? 120 : 78)
    texto(b.titulo, M, y + 10, 13, { n: true, max: W - 2 * M })
    y += 18
    if (b.nota) {
      texto(b.nota, M, y + 9, 9, { c: FRACO, max: W - 2 * M })
      y += 14
    }
    y += 6
    if (b.resumo?.length) {
      const cols = Math.min(b.resumo.length, doc.deitado ? 6 : 4)
      const w = (W - 2 * M - (cols - 1) * 8) / cols
      for (let i = 0; i < b.resumo.length; i += cols) {
        garantir(60)
        b.resumo.slice(i, i + cols).forEach(([r, v], k) => {
          const x = M + k * (w + 8)
          caixa(x, y, w, 52, CLARO, 12)
          texto(r, x + 11, y + 19, 8.5, { c: FRACO, max: w - 20 })
          let t = 15
          while (t > 9 && largura(limpa(v), t, true) > w - 20) t -= 0.5
          texto(v, x + 11, y + 39, t, { n: true, max: w - 20 })
        })
        y += 60
      }
      y += 6
    }
    if (b.barras?.length) {
      const max = Math.max(1, ...b.barras.map((x) => x.valor)), h = 84
      const passo = (W - 2 * M) / b.barras.length, w = Math.min(34, passo * 0.6)
      b.barras.forEach((x, i) => {
        const cx = M + passo * (i + 0.5), a = (x.valor / max) * h
        caixa(cx - w / 2, y + 12 + h - a, w, Math.max(1, a), x.valor === max ? ACENTO : [0.62, 0.78, 0.85], 6)
        const v = limpa(x.texto), r = limpa(x.rotulo)
        texto(v, cx - largura(v, 8, true) / 2, y + 8 + h - a, 8, { n: true })
        texto(r, cx - largura(r, 8) / 2, y + h + 24, 8, { c: FRACO })
      })
      y += h + 42
    }
    if (b.colunas && b.linhas) {
      const cols = b.colunas, tam = cols.length > 8 ? 7.5 : 8.5
      const txt = (v: Celula) => limpa(typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 }) : String(v))
      // largura pelo conteúdo; se não couber, as colunas de texto encolhem
      const amostra = b.linhas.slice(0, 400)
      const quer = cols.map((c, i) => Math.min(230, Math.max(largura(limpa(c.t), tam, true), ...amostra.map((l) => largura(txt(l[i] ?? ''), tam)), b.total ? largura(txt(b.total[i] ?? ''), tam, true) : 0)) + 14)
      const util = W - 2 * M
      const firme = quer.map((w, i) => cols[i].num || w < 74) // número, data e texto curto não encolhem
      const fixo = quer.reduce((s, w, i) => s + (firme[i] ? w : 0), 0), solto = quer.reduce((s, w, i) => s + (firme[i] ? 0 : w), 0)
      const fator = solto && fixo < util * 0.75 ? Math.max(0.15, (util - fixo) / solto) : util / (fixo + solto)
      const ws = quer.map((w, i) => (solto && fixo < util * 0.75 ? (firme[i] ? w : w * fator) : w * fator))
      const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((s, w) => s + w, 0))
      const celulas = (l: Celula[], yy: number, o: { n?: boolean; c?: Cor }) => cols.forEach((c, i) => texto(txt(l[i] ?? ''), c.num ? xs[i] + ws[i] - 7 : xs[i] + 7, yy, tam, { ...o, dir: c.num, max: ws[i] - 9 }))
      const cabeca = () => {
        caixa(M, y, util, 20, CLARO, 8)
        celulas(cols.map((c) => c.t), y + 13.5, { n: true, c: FRACO })
        y += 22
      }
      garantir(60)
      cabeca()
      b.linhas.forEach((l, i) => {
        // a última linha não se separa do total
        if (y + (b.total && i === b.linhas!.length - 1 ? 43 : 19) > pe) {
          nova()
          cabeca()
        }
        celulas(l, y + 12.5, {})
        y += 19
        caixa(M, y - 0.5, util, 0.5, LINHA)
      })
      if (!b.linhas.length) {
        texto('Nada para mostrar com esses filtros.', M + 7, y + 13, 9, { c: FRACO })
        y += 20
      }
      if (b.total) {
        garantir(24)
        celulas(b.total, y + 14, { n: true })
        y += 22
      }
    }
    y += 24
  }
  paginas.push(out)

  const n = paginas.length
  const objs: string[] = []
  const add = (s: string) => objs.push(s)
  add('<< /Type /Catalog /Pages 2 0 R /Lang (pt-BR) /ViewerPreferences << /DisplayDocTitle true >> >>')
  add(`<< /Type /Pages /Count ${n} /Kids [${paginas.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] >>`)
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
  add(`<< /Title (${cod(limpa(`${doc.titulo} - ${doc.empresa}`))}) /Creator (Sistema CRM T2C) >>`)
  paginas.forEach((p, i) => {
    out = ''
    texto(`Gerado por ${doc.autor} no Sistema CRM T2C`, M, H - M + 14, 8, { c: FRACO })
    texto(`${i + 1} de ${n}`, W - M, H - M + 14, 8, { c: FRACO, dir: true })
    const c = p + out
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${7 + i * 2} 0 R /Resources << /Font << /R 3 0 R /B 4 0 R >> >> >>`)
    add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`)
  })
  let pdf = '%PDF-1.4\n'
  const pos = objs.map((o, i) => {
    const p = pdf.length
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`
    return p
  })
  const x = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer << /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF`
  return new Blob([pdf], { type: 'application/pdf' }) // só ASCII: os acentos vão em código
}
