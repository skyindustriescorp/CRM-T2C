import { describe, expect, it } from 'vitest'
import { criarCsv, lerCsv, arrumar } from './planilha'
import { adivinhar, lerData, lerNumero, preparar, type Contexto } from './importar'
import { criarPdf } from './pdf'
import { db } from '../db'

const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Partial<Storage> }).localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => void mem.set(k, v), removeItem: (k) => void mem.delete(k), clear: () => mem.clear() }

let n = 0
const s = { usuarioId: '', empresaId: '' }
function novaEmpresa() {
  localStorage.clear()
  db.restaurarExemplo()
  const u = db.autenticar('conta@nova.demo', 'demo123')!
  Object.assign(s, { usuarioId: u.id, empresaId: u.empresaId })
  return s
}
const ctx = (): Contexto => ({ contatos: db.listar('contatos', s), produtos: db.listar('produtos', s), vendas: db.listar('vendas', s), negocios: db.listar('negocios', s), usuarios: db.listar('usuarios', s), funil: db.listar('funis', s)[0], config: db.listar('configs', s)[0], novoId: () => `t${++n}` })

describe('importar e exportar', () => {
  it('lê números e datas do jeito brasileiro', () => {
    expect(lerNumero('R$ 1.234,56')).toBe(1234.56)
    expect(lerNumero('1234.5')).toBe(1234.5)
    expect(lerData('05/11/2026')).toBe('2026-11-05')
  })
  it('CSV vai e volta sem perder aspas nem ponto e vírgula', async () => {
    const t = await criarCsv(['Nome', 'Obs'], [['Ana; "a boa"', 'linha']]).text()
    expect(arrumar(lerCsv(t))[1]).toEqual(['Ana; "a boa"', 'linha'])
  })
  it('importa contatos, não duplica na segunda vez e desfaz', () => {
    novaEmpresa()
    const cab = ['Nome', 'Celular'], ls = [['Ana', '(11) 98888-7777'], ['Bia', '11 97777-6666']]
    const p = preparar('contatos', ls, adivinhar('contatos', cab), ctx(), 'atualizar')
    const desfazer = db.importar(s, p.lote, 'teste')
    expect(db.listar('contatos', s)).toHaveLength(2)
    expect(preparar('contatos', ls, adivinhar('contatos', cab), ctx(), 'pular').lote.criar.contatos).toHaveLength(0)
    desfazer()
    expect(db.listar('contatos', s)).toHaveLength(0)
  })
  it('vendedor não importa', () => {
    novaEmpresa()
    const v = db.autenticar('bianca@aurora.demo', 'demo123')!
    const p = preparar('contatos', [['Ana', '11988887777']], adivinhar('contatos', ['Nome', 'Celular']), ctx(), 'pular')
    expect(() => db.importar({ usuarioId: v.id, empresaId: v.empresaId }, p.lote, 'x')).toThrow()
  })
  it('PDF abre e fecha certo, com muitas linhas', async () => {
    const t = await criarPdf({ empresa: 'E', titulo: 'T', sub: 's', autor: 'a', blocos: [{ titulo: 'B', colunas: [{ t: 'A' }], linhas: Array.from({ length: 300 }, (_, i) => [`linha (${i})`]), total: ['fim'] }] }).text()
    expect(t.startsWith('%PDF-1.')).toBe(true)
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true)
  })
})
