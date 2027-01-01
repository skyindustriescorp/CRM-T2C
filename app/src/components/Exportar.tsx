import { useState } from 'react'
import { Download, FileDown, Printer } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { db } from '../lib/db'
import { dinheiro } from '../lib/format'
import { criarCsv, criarXlsx, type Celula } from '../lib/io/planilha'
import { criarPdf, type BlocoPdf } from '../lib/io/pdf'
import { imprimirPdf, nomeArquivo, salvarArquivo } from '../lib/io/arquivo'
import { Botao, Modal, Pilulas, useAvisos } from './ui'

export interface BlocoExportar extends Omit<BlocoPdf, 'colunas' | 'linhas'> {
  colunas: { t: string; num?: boolean; dinheiro?: boolean; /** só entra se a pessoa marcar */ extra?: boolean }[]
  linhas: Celula[][]
  /** no PDF aparece só como quadros; na planilha vira tabela */
  soResumo?: boolean
}
export interface DocExportar {
  titulo: string
  /** período e filtros que valem para este arquivo */
  sub: string
  blocos: BlocoExportar[]
}
type Formato = 'pdf' | 'xlsx' | 'csv'

/**
 * Botão "Exportar". Com vários blocos (relatórios) a pessoa escolhe as partes;
 * com um só (listas) escolhe as colunas. Sai em PDF, Excel ou CSV.
 */
export function Exportar({ doc, compacto }: { doc: () => DocExportar; compacto?: boolean }) {
  const { sessao, empresa, usuario } = useAuth()
  const { tentar } = useAvisos()
  const [d, setD] = useState<DocExportar | null>(null)
  const [formato, setFormato] = useState<Formato>('pdf')
  const [fora, setFora] = useState<Set<number>>(new Set())
  const lista = !!d && d.blocos.length === 1
  const opcoes = !d ? [] : lista ? d.blocos[0].colunas.map((c) => c.t) : d.blocos.map((b) => b.titulo)
  const nada = !!d && fora.size >= opcoes.length

  const abrir = () => {
    const x = doc()
    setD(x)
    setFora(new Set(x.blocos.length === 1 ? x.blocos[0].colunas.flatMap((c, i) => (c.extra ? [i] : [])) : []))
  }
  const blocos = () => escolhidos().map((b) => ({ ...b, linhas: b.linhas.map((l) => l.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))) }))
  const escolhidos = (): BlocoExportar[] => {
    if (!lista) return d!.blocos.filter((_, i) => !fora.has(i))
    const b = d!.blocos[0], fica = (_: unknown, i: number) => !fora.has(i)
    return [{ ...b, colunas: b.colunas.filter(fica), linhas: b.linhas.map((l) => l.filter(fica)), total: b.total?.filter(fica) }]
  }
  const pdf = () => {
    const bs = blocos()
    const real = (b: BlocoExportar, l: Celula[]) => l.map((v, i) => (b.colunas[i].dinheiro && typeof v === 'number' ? dinheiro(v) : v))
    return criarPdf({
      empresa: empresa!.nome,
      titulo: d!.titulo,
      sub: d!.sub,
      autor: usuario!.nome,
      deitado: Math.max(...bs.map((b) => b.colunas.length)) > 7,
      blocos: bs.map((b) => (b.soResumo ? { titulo: b.titulo, resumo: b.resumo } : { ...b, colunas: b.colunas.map((c) => ({ t: c.t, num: c.num || c.dinheiro })), linhas: b.linhas.map((l) => real(b, l)), total: b.total && real(b, b.total) })),
    })
  }
  const fechar = () => setD(null)
  const sair = (imprimir: boolean) => {
    const nome = `${nomeArquivo(d!.titulo)}-${new Date().toLocaleDateString('sv')}`
    const ok = tentar(() => {
      if (imprimir) imprimirPdf(pdf())
      else if (formato === 'pdf') salvarArquivo(pdf(), `${nome}.pdf`)
      else if (formato === 'xlsx') salvarArquivo(criarXlsx(blocos().map((b) => ({ nome: b.titulo, cab: b.colunas.map((c) => c.t), linhas: b.linhas }))), `${nome}.xlsx`)
      else blocos().forEach((b) => salvarArquivo(criarCsv(b.colunas.map((c) => c.t), b.linhas), `${lista ? nome : `${nome}-${nomeArquivo(b.titulo)}`}.csv`))
      db.registrar(sessao!, 'exportou', 'relatorios', `${d!.titulo} em ${imprimir ? 'papel' : formato.toUpperCase()}`)
    }, imprimir ? undefined : 'Arquivo pronto')
    if (ok) fechar()
  }

  return (
    <>
      <Botao tamanho={compacto ? 'sm' : 'md'} variante={compacto ? 'fantasma' : 'secundario'} icone={<Download className={compacto ? 'size-3.5' : 'size-4'} />} onClick={abrir}>
        Exportar
      </Botao>
      <Modal
        aberto={!!d}
        titulo={`Exportar ${d?.titulo.toLowerCase() ?? ''}`}
        onFechar={fechar}
        rodape={
          <>
            {formato === 'pdf' && <Botao icone={<Printer className="size-4" />} disabled={nada} onClick={() => sair(true)}>Imprimir</Botao>}
            <Botao variante="primario" icone={<FileDown className="size-4" />} disabled={nada} onClick={() => sair(false)}>Baixar {formato === 'xlsx' ? 'Excel' : formato.toUpperCase()}</Botao>
          </>
        }
      >
        {d && (
          <div className="flex flex-col gap-5">
            <p>{d.sub}</p>
            <div className="w-fit"><Pilulas<Formato> rotulo="Formato" valor={formato} onChange={setFormato} opcoes={[{ v: 'pdf', t: 'PDF' }, { v: 'xlsx', t: 'Excel' }, { v: 'csv', t: 'CSV' }]} /></div>
            <fieldset>
              <legend className="flex w-full items-center justify-between text-texto font-medium mb-2">
                {lista ? 'Colunas' : 'O que entra'}
                <button type="button" className="text-[13px] font-normal text-acento-texto hover:underline" onClick={() => setFora(fora.size ? new Set() : new Set(opcoes.map((_, i) => i)))}>
                  {fora.size ? 'Marcar tudo' : 'Desmarcar tudo'}
                </button>
              </legend>
              <div className={lista ? 'grid grid-cols-2 gap-x-4' : 'grid'}>
                {opcoes.map((t, i) => (
                  <label key={t} className="flex items-center gap-2.5 min-h-9 cursor-pointer hover:text-texto">
                    <input
                      type="checkbox"
                      checked={!fora.has(i)}
                      onChange={() => {
                        const s = new Set(fora)
                        if (!s.delete(i)) s.add(i)
                        setFora(s)
                      }}
                    />
                    {t}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        )}
      </Modal>
    </>
  )
}
