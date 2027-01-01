const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('pt-BR')
const compacto = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })

export const dinheiro = (v: number) => brl.format(v)
export const dinheiro0 = (v: number) => brl0.format(v)
export const numero = (v: number) => num.format(v)
export const compact = (v: number) => compacto.format(v)
/** Peças (itens) de uma venda: soma das quantidades. */
export const pecasVenda = (v: { itens: { quantidade: number }[] }) => v.itens.reduce((s, i) => s + i.quantidade, 0)
/** PA = peças vendidas ÷ atendimentos com venda. */
export const calcPA = (vendas: { itens: { quantidade: number }[] }[]) => (vendas.length ? vendas.reduce((s, v) => s + pecasVenda(v), 0) / vendas.length : 0)
export const decimal = (v: number, casas = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
export const pct = (v: number, casas = 1) => `${(v * 100).toFixed(casas).replace('.', ',')}%`

/** Separa reais e centavos para mostrar os centavos menores. */
export function partesDinheiro(v: number) {
  const s = brl.format(v)
  const i = s.lastIndexOf(',')
  return { inteiro: s.slice(0, i), centavos: s.slice(i) }
}

export function data(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: Math.abs(d.getTime() - Date.now()) < 300 * 86400000 ? undefined : 'numeric' }).replace('.', '')
}

export function dataHora(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

export function hora(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export function relativo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.round(diff / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  if (d < 30) return `há ${d} ${d === 1 ? 'dia' : 'dias'}`
  return data(iso)
}

export function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

/** Dia no fuso da pessoa, em AAAA-MM-DD. */
export function diaLocal(d: Date | string = new Date()) {
  const x = typeof d === 'string' ? new Date(d.length === 10 ? d + 'T12:00:00' : d) : d
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
/** 30/12/2026 */
export const diaMes = (d: string) => (d ? diaLocal(d).split('-').reverse().join('/') : '')
export const hoje = () => diaLocal()
/** Primeiro dia dos últimos n dias, contando hoje. A mesma conta vale em todas as telas, para os números baterem. */
export function inicioPeriodo(n: number) {
  const d = new Date()
  d.setDate(d.getDate() - n + 1)
  return diaLocal(d)
}
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000)
/** Período como texto: "1 de dez a 30 de dez". */
export const textoPeriodo = (n: number) => `${data(inicioPeriodo(n))} a ${data(hoje())}`

export function totalVenda(v: { itens: { quantidade: number; preco: number }[]; desconto: number }) {
  return Math.max(0, v.itens.reduce((s, i) => s + i.quantidade * i.preco, 0) - v.desconto)
}
