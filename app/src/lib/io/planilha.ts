import { abrirZip, criarZip } from './zip'

export type Celula = string | number
export type Linhas = Celula[][]

/* ---------- Escrever .xlsx ---------- */
const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
export const letra = (i: number): string => (i < 26 ? '' : letra(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))

/** Cada aba: nome, cabeçalho e linhas. Número vira número de verdade, para somar no Excel. */
export function criarXlsx(abas: { nome: string; cab: string[]; linhas: Linhas; texto?: number[] }[]) {
  const usados = new Set<string>()
  const nomes = abas.map((a) => {
    const base = a.nome.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || 'Planilha'
    let n = base
    for (let i = 2; usados.has(n.toLowerCase()); i++) n = `${base} ${i}`
    usados.add(n.toLowerCase())
    return n
  })
  const cel = (v: Celula, c: number, l: number, estilo: number) => {
    const r = `${letra(c)}${l}`
    if (typeof v === 'number' && isFinite(v)) return `<c r="${r}" s="${estilo || (Number.isInteger(v) ? 0 : 2)}"><v>${v}</v></c>`
    return v === '' ? '' : `<c r="${r}" t="inlineStr" s="${estilo}"><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`
  }
  const folhas = abas.map((a) => {
    const larg = a.cab.map((c, i) => Math.min(48, Math.max(10, c.length + 3, ...a.linhas.slice(0, 200).map((l) => String(l[i] ?? '').length + 2))))
    const linhas = [a.cab, ...a.linhas].map((l, i) => `<row r="${i + 1}">${l.map((v, c) => cel(v, c, i + 1, i ? 0 : 1)).join('')}</row>`).join('')
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${linhas}</sheetData></worksheet>`
  })
  const cab = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const zip = criarZip([
    ['[Content_Types].xml', `${cab}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${folhas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${cab}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${cab}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${folhas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${folhas.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${cab}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B6C8C"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs></styleSheet>`],
    ...folhas.map((f, i) => [`xl/worksheets/sheet${i + 1}.xml`, f] as [string, string]),
  ])
  return new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

/** Texto que começa com = + - @ pode virar fórmula ao abrir no Excel: leva um apóstrofo na frente. */
const semFormula = (s: string) => (/^[=+@\t\r]|^-(?![\d.,\s]*$)/.test(s) ? `'${s}` : s)
export function criarCsv(cab: string[], linhas: Linhas) {
  const c = (v: Celula) => `"${(typeof v === 'number' ? String(v).replace('.', ',') : semFormula(v)).replace(/"/g, '""')}"`
  return new Blob(['\ufeff' + [cab, ...linhas].map((l) => l.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
}

/* ---------- Ler ---------- */
export function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^\ufeff/, '')
  // o separador é o que mais aparece na primeira linha, fora das aspas
  const primeira = (t.match(/^(?:"(?:[^"]|"")*"|[^"\r\n])*/)?.[0] ?? '').replace(/"(?:[^"]|"")*"/g, '')
  const sep = ['\t', ';', ',', '|'].map((s) => [s, primeira.split(s).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const linhas: string[][] = []
  let l: string[] = [], c = '', aspas = false
  for (let i = 0; i < t.length; i++) {
    const x = t[i]
    if (aspas) {
      if (x === '"' && t[i + 1] === '"') (c += '"'), i++
      else if (x === '"') aspas = false
      else c += x
    } else if (x === '"' && !c) aspas = true
    else if (x === sep) l.push(c), (c = '')
    else if (x === '\n' || x === '\r') {
      if (x === '\r' && t[i + 1] === '\n') i++
      linhas.push([...l, c])
      l = []
      c = ''
    } else c += x
  }
  if (c || l.length) linhas.push([...l, c])
  return linhas
}

/** Dia 1 do Excel é 01/01/1900 (com o erro histórico do ano bissexto). */
export const dataExcel = (n: number) => new Date(Math.round((n - 25569) * 86400000)).toISOString().slice(0, 10)

async function lerXlsx(b: Uint8Array<ArrayBuffer>): Promise<string[][]> {
  const abrir = abrirZip(b)
  const xml = async (n: string) => {
    const t = await abrir(n)
    return t == null ? null : new DOMParser().parseFromString(t, 'application/xml')
  }
  const tags = (d: Document | Element | null, n: string) => (d ? [...d.getElementsByTagNameNS('*', n)] : [])
  const livro = await xml('xl/workbook.xml')
  if (!livro) throw new Error('sem planilha')
  const rels = new Map(tags(await xml('xl/_rels/workbook.xml.rels'), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target') ?? '']))
  const textos = tags(await xml('xl/sharedStrings.xml'), 'si').map((s) => tags(s, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent).join(''))
  // quais estilos são data
  const est = await xml('xl/styles.xml')
  const formatos = new Map(tags(est, 'numFmt').map((f) => [f.getAttribute('numFmtId'), f.getAttribute('formatCode') ?? '']))
  const xfs = tags(tags(est, 'cellXfs')[0] ?? null, 'xf').map((x) => {
    const id = Number(x.getAttribute('numFmtId') ?? 0)
    const cod = (formatos.get(String(id)) ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')
    return (id >= 14 && id <= 17) || id === 22 || /[dy]/i.test(cod)
  })
  const base1904 = tags(livro, 'workbookPr')[0]?.getAttribute('date1904') === '1'
  // primeira aba que tem conteúdo
  for (const aba of tags(livro, 'sheet').filter((s) => !s.getAttribute('state'))) {
    const alvo = rels.get(aba.getAttribute('r:id') ?? aba.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')) ?? ''
    const folha = await xml(alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`)
    const linhas: string[][] = []
    for (const r of tags(folha, 'row')) {
      const l: string[] = []
      for (const c of tags(r, 'c')) {
        const ref = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]
        const col = ref ? [...ref].reduce((s, x) => s * 26 + x.charCodeAt(0) - 64, 0) - 1 : l.length
        const v = tags(c, 'v')[0]?.textContent ?? '', t = c.getAttribute('t')
        const ehData = xfs[Number(c.getAttribute('s') ?? 0)] && v !== '' && !isNaN(Number(v))
        l[col] = t === 's' ? (textos[Number(v)] ?? '') : t === 'inlineStr' ? tags(c, 't').map((x) => x.textContent).join('') : t === 'b' ? (v === '1' ? 'Sim' : 'Não') : t === 'e' ? '' : t !== 'str' && ehData ? dataExcel(Number(v) + (base1904 ? 1462 : 0)) : t !== 'str' && v !== '' && !isNaN(Number(v)) ? numeroPt(Number(v)) : v
      }
      linhas.push(Array.from(l, (x) => x ?? ''))
    }
    if (linhas.some((l) => l.some(Boolean))) return linhas
  }
  return []
}
/** Número do Excel vira texto no jeito brasileiro, igual ao que a pessoa vê na tela. */
const numeroPt = (n: number) => String(Number(n.toPrecision(14))).replace('.', ',')

/** Agenda do celular (.vcf). */
function lerVcf(texto: string): string[][] {
  const saida = [['Nome', 'Telefone', 'E-mail', 'Cidade']]
  const abrirQp = (s: string) => {
    const b = s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, '%$1')
    try {
      return decodeURIComponent(b)
    } catch {
      return s
    }
  }
  for (const bloco of texto.replace(/\r?\n[ \t]/g, '').split(/BEGIN:VCARD/i).slice(1)) {
    const pega = (k: string) => {
      const m = bloco.match(new RegExp(`^(?:item\\d+\\.)?${k}((?:;[^:\\r\\n]*)?):(.*)$`, 'im'))
      return m ? (/QUOTED-PRINTABLE/i.test(m[1]) ? abrirQp(m[2]) : m[2]).trim().replace(/\\([,;])/g, '$1') : ''
    }
    const nome = pega('FN') || pega('N').split(';').filter(Boolean).reverse().join(' ')
    if (nome || pega('TEL')) saida.push([nome, pega('TEL').replace(/^tel:/i, ''), pega('EMAIL'), pega('ADR').split(';')[3] ?? ''])
  }
  return saida
}

export async function lerArquivo(f: File): Promise<string[][]> {
  const b = new Uint8Array(await f.arrayBuffer())
  let linhas: string[][]
  if (b[0] === 0x50 && b[1] === 0x4b) linhas = await lerXlsx(b)
  else if (b[0] === 0xd0 && b[1] === 0xcf) throw new Error('Esse arquivo é do Excel antigo (.xls). Abra no Excel, use "Salvar como" e escolha .xlsx.')
  else if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44) throw new Error('PDF não dá para importar. Peça ao sistema antigo uma planilha em Excel ou CSV.')
  else {
    let t: string
    try {
      t = new TextDecoder('utf-8', { fatal: true }).decode(b)
    } catch {
      t = new TextDecoder('windows-1252').decode(b) // CSV salvo pelo Excel no Windows
    }
    linhas = /BEGIN:VCARD/i.test(t.slice(0, 200)) ? lerVcf(t) : lerCsv(t)
  }
  return arrumar(linhas)
}

/** Tira linhas vazias e títulos soltos acima do cabeçalho. */
export function arrumar(linhas: string[][]) {
  let l = linhas.map((x) => x.map((c) => c.trim())).filter((x) => x.some(Boolean))
  const cheias = (x: string[]) => x.filter(Boolean).length
  const max = Math.max(0, ...l.slice(0, 20).map(cheias))
  const cab = l.findIndex((x) => cheias(x) >= Math.max(1, Math.ceil(max * 0.6)))
  if (cab > 0) l = l.slice(cab)
  const cols = Math.max(0, ...l.map((x) => x.length))
  return l.map((x) => Array.from({ length: cols }, (_, i) => x[i] ?? ''))
}
