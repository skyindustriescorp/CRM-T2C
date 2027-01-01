import { useSearchParams } from 'react-router-dom'
import { hoje, inicioPeriodo } from './format'

/** Filtros no endereço da página: qualquer número do sistema pode abrir uma lista já filtrada, e o "voltar" funciona. */
export function useFiltro() {
  const [params, setParams] = useSearchParams()
  return {
    pega: (k: string, padrao = '') => params.get(k) ?? padrao,
    muda: (o: Record<string, string | null | undefined>) => {
      const n = new URLSearchParams(params)
      Object.entries(o).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)))
      setParams(n, { replace: true })
    },
  }
}

export const PERIODOS: Record<string, string> = { mes: 'Este mês', '7': 'Últimos 7 dias', '30': 'Últimos 30 dias', '90': 'Últimos 90 dias', '180': 'Últimos 6 meses', tudo: 'Tudo' }

/** Primeiro dia que entra no período ('' = desde sempre). */
export const desde = (periodo: string) => (periodo === 'mes' ? hoje().slice(0, 8) + '01' : Number(periodo) ? inicioPeriodo(Number(periodo)) : '')
