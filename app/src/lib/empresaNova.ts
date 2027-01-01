import { hashSenha } from './hash'
import type { NomeTabela, Tabelas } from './types'

/** Conta de demonstração de quem acabou de contratar: só o dono, um funil e as listas padrão. Nenhum dado. */
export const EMPRESA_NOVA = 'emp-nova'
export const listasPadrao = () => ({ origens: ['WhatsApp', 'Instagram', 'Indicação', 'Site'], tags: ['VIP', 'Recompra'], categorias: ['Geral'], pagamentos: ['Pix', 'Cartão de crédito', 'Boleto', 'Dinheiro'], motivosPerda: ['Preço', 'Prazo', 'Concorrente', 'Desistiu', 'Sem resposta'] })
export const etapasPadrao = (id: () => string) => [
  { id: id(), nome: 'Novo lead', tipo: 'aberta' as const },
  { id: id(), nome: 'Qualificado', tipo: 'aberta' as const },
  { id: id(), nome: 'Proposta', tipo: 'aberta' as const },
  { id: id(), nome: 'Ganho', tipo: 'ganho' as const },
  { id: id(), nome: 'Perdido', tipo: 'perdido' as const },
]

export function garantirEmpresaNova(b: { [K in NomeTabela]: Tabelas[K][] }) {
  if (b.empresas.some((e) => e.id === EMPRESA_NOVA)) return false
  const criadoEm = new Date().toISOString()
  let n = 0
  b.empresas.push({ id: EMPRESA_NOVA, nome: 'Empresa Nova', slug: 'empresa-nova', segmento: '', cidade: '', plano: 'Essencial', ativo: true, whatsapp: '', criadoEm })
  b.usuarios.push({ id: 'usr-nova', empresaId: EMPRESA_NOVA, nome: 'Você', email: 'conta@nova.demo', senhaHash: hashSenha('demo123'), cargo: 'dono', telefone: '', metaMensal: 0, comissao: 0, ativo: true, criadoEm })
  b.funis.push({ id: 'fun-nova', empresaId: EMPRESA_NOVA, nome: 'Vendas', etapas: etapasPadrao(() => `et-nova-${++n}`) })
  b.configs.push({ id: 'cfg-nova', empresaId: EMPRESA_NOVA, ...listasPadrao() })
  return true
}
