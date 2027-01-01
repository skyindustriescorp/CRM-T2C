/** Leitura e escrita de arquivos .zip, que é o que existe por dentro de um .xlsx. */
const TAB = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n >>> 0
})
function crc32(b: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function criarZip(arquivos: [string, string][]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder()
  const partes: Uint8Array[] = [], indice: Uint8Array[] = []
  let pos = 0
  for (const [nome, texto] of arquivos) {
    const n = enc.encode(nome), d = enc.encode(texto), crc = crc32(d)
    const cab = (assin: number, central: boolean) => {
      const v = new DataView(new ArrayBuffer(central ? 46 : 30))
      let o = 0
      const u16 = (x: number) => (v.setUint16(o, x, true), (o += 2))
      const u32 = (x: number) => (v.setUint32(o, x, true), (o += 4))
      u32(assin)
      if (central) u16(20)
      u16(20); u16(0x0800); u16(0); u16(0); u16(0x5c21)
      u32(crc); u32(d.length); u32(d.length); u16(n.length); u16(0)
      if (central) { u16(0); u16(0); u16(0); u32(0); u32(pos) }
      return new Uint8Array(v.buffer)
    }
    indice.push(cab(0x02014b50, true), n)
    const local = cab(0x04034b50, false)
    partes.push(local, n, d)
    pos += local.length + n.length + d.length
  }
  const tam = indice.reduce((s, x) => s + x.length, 0)
  const f = new DataView(new ArrayBuffer(22))
  f.setUint32(0, 0x06054b50, true)
  f.setUint16(8, arquivos.length, true)
  f.setUint16(10, arquivos.length, true)
  f.setUint32(12, tam, true)
  f.setUint32(16, pos, true)
  const todas = [...partes, ...indice, new Uint8Array(f.buffer)]
  const saida = new Uint8Array(todas.reduce((s, x) => s + x.length, 0))
  let o = 0
  for (const p of todas) {
    saida.set(p, o)
    o += p.length
  }
  return saida
}

async function inflar(b: Uint8Array<ArrayBuffer>) {
  const s = new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(s).arrayBuffer())
}

/** Devolve uma função que abre um arquivo de dentro do zip pelo nome. */
export function abrirZip(b: Uint8Array<ArrayBuffer>) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let fim = b.length - 22
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--
  if (fim < 0) throw new Error('zip inválido')
  const itens = new Map<string, { metodo: number; tam: number; pos: number }>()
  let o = v.getUint32(fim + 16, true)
  for (let i = v.getUint16(fim + 10, true); i > 0 && v.getUint32(o, true) === 0x02014b50; i--) {
    const n = v.getUint16(o + 28, true)
    const nome = new TextDecoder().decode(b.subarray(o + 46, o + 46 + n))
    itens.set(nome, { metodo: v.getUint16(o + 10, true), tam: v.getUint32(o + 20, true), pos: v.getUint32(o + 42, true) })
    o += 46 + n + v.getUint16(o + 30, true) + v.getUint16(o + 32, true)
  }
  return async (nome: string): Promise<string | null> => {
    const it = itens.get(nome)
    if (!it) return null
    const ini = it.pos + 30 + v.getUint16(it.pos + 26, true) + v.getUint16(it.pos + 28, true)
    const d = b.slice(ini, ini + it.tam)
    return new TextDecoder().decode(it.metodo === 8 ? await inflar(d) : d)
  }
}
