// Tipos do Salve (CRM).
// Toda tabela de dados de empresa tem `empresaId`: é por ele que o isolamento entre empresas acontece
// (no modo local, na camada db.ts; no Supabase, por Row Level Security — ver supabase/schema.sql).

export type Cargo = 'admin' | 'dono' | 'gerente' | 'vendedor'

export interface Empresa {
  id: string
  nome: string
  /** pedaço do endereço: salvecrm.online/slug. Único, minúsculo, sem acento. */
  slug: string
  segmento: string
  cidade: string
  plano: 'Essencial' | 'Profissional' | 'Completo'
  ativo: boolean
  whatsapp: string
  criadoEm: string
}

export interface Usuario {
  id: string
  empresaId: string | null // null = equipe T2C (admin)
  nome: string
  email: string
  senhaHash: string
  cargo: Cargo
  telefone: string
  metaMensal: number
  comissao: number // %
  ativo: boolean
  criadoEm: string
}

export type StatusContato = 'lead' | 'cliente' | 'inativo'

export interface Contato {
  id: string
  empresaId: string
  nome: string
  telefone: string
  email: string
  cidade: string
  origem: string
  status: StatusContato
  tags: string[]
  responsavelId: string | null
  interesse: string
  resumoIA: string
  observacoes: string
  criadoEm: string
  /** veio de planilha: é cliente antigo, então não conta como "novo contato" no Painel */
  importado?: boolean
  ultimoContato: string
}

export type TipoEtapa = 'aberta' | 'ganho' | 'perdido'
export interface Etapa {
  id: string
  nome: string
  tipo: TipoEtapa
}
export interface Funil {
  id: string
  empresaId: string
  nome: string
  etapas: Etapa[]
}

export interface Negocio {
  id: string
  empresaId: string
  funilId: string
  etapaId: string
  titulo: string
  contatoId: string | null
  valor: number
  responsavelId: string | null
  previsao: string
  origem: string
  motivoPerda: string
  criadoEm: string
  atualizadoEm: string
}

export interface Produto {
  id: string
  empresaId: string
  nome: string
  sku: string
  categoria: string
  tipo: 'produto' | 'servico'
  preco: number
  custo: number
  estoque: number
  estoqueMinimo: number
  ativo: boolean
  criadoEm: string
}

export interface Movimento {
  id: string
  empresaId: string
  produtoId: string
  tipo: 'entrada' | 'saida' | 'ajuste'
  quantidade: number
  motivo: string
  usuarioId: string | null
  criadoEm: string
}

export interface ItemVenda {
  produtoId: string
  quantidade: number
  preco: number
}
export type StatusVenda = 'paga' | 'pendente' | 'cancelada'
export interface Venda {
  id: string
  empresaId: string
  numero: number
  contatoId: string | null
  vendedorId: string | null
  itens: ItemVenda[]
  desconto: number
  pagamento: string
  canal: string
  status: StatusVenda
  data: string
  criadoEm: string
}

export interface Mensagem {
  id: string
  de: 'cliente' | 'bot' | 'atendente'
  autorId?: string | null
  texto: string
  em: string
}
export type StatusConversa = 'bot' | 'aguardando' | 'humano' | 'encerrada'
export interface Conversa {
  id: string
  empresaId: string
  contatoId: string
  status: StatusConversa
  atendenteId: string | null
  naoLidas: number
  mensagens: Mensagem[]
  atualizadaEm: string
  criadoEm: string
}

export interface Tarefa {
  id: string
  empresaId: string
  titulo: string
  contatoId: string | null
  responsavelId: string | null
  vence: string
  prioridade: 'baixa' | 'media' | 'alta'
  feita: boolean
  criadoEm: string
}

export interface Auditoria {
  id: string
  empresaId: string | null
  usuarioId: string | null
  acao: 'criou' | 'editou' | 'apagou' | 'entrou' | 'exportou' | 'importou' | 'restaurou'
  entidade: string
  entidadeId: string | null
  resumo: string
  criadoEm: string
}

export interface Config {
  id: string
  empresaId: string
  origens: string[]
  tags: string[]
  categorias: string[]
  pagamentos: string[]
  motivosPerda: string[]
  /** passo a passo inicial já concluído ou dispensado */
  inicioFeito?: boolean
}

export interface Tabelas {
  empresas: Empresa
  usuarios: Usuario
  contatos: Contato
  funis: Funil
  negocios: Negocio
  produtos: Produto
  movimentos: Movimento
  vendas: Venda
  conversas: Conversa
  tarefas: Tarefa
  auditoria: Auditoria
  configs: Config
}
export type NomeTabela = keyof Tabelas

export interface Sessao {
  usuarioId: string
  empresaId: string | null // empresa aberta agora
  suporte?: boolean // admin T2C dentro de uma empresa
}
