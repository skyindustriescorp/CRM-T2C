import type { Cargo, NomeTabela, Sessao, Usuario } from './types'

export type Acao = 'ler' | 'criar' | 'editar' | 'apagar'

/** Cargo efetivo dentro da empresa aberta (admin T2C em modo suporte age como dono). */
export function cargoEfetivo(u: Usuario, s: Sessao): Cargo {
  if (u.cargo === 'admin') return s.empresaId ? 'dono' : 'admin'
  return u.cargo
}

const dadosEmpresa: NomeTabela[] = ['contatos', 'funis', 'negocios', 'produtos', 'movimentos', 'vendas', 'conversas', 'tarefas', 'configs']

/** Dono de uma linha, para a regra "vendedor só edita o que é dele". */
function donoDaLinha(tabela: NomeTabela, row: Record<string, unknown>): unknown {
  if (tabela === 'vendas') return row.vendedorId
  if (tabela === 'conversas') return row.atendenteId ?? null
  return row.responsavelId
}

/**
 * Regra única de permissão. A mesma matriz está no banco real (supabase/schema.sql).
 * - dono: tudo dentro da empresa.
 * - gerente: tudo nos dados; na equipe, só gerentes e vendedores; empresa só leitura.
 * - vendedor: vê só os dados dele (vendas, negócios, tarefas, contatos dele ou sem dono);
 *   conversas são compartilhadas (mesmo WhatsApp). Cria em nome dele, edita só o que é dele,
 *   não apaga nada; não mexe em produtos, estoque, equipe nem configurações.
 */
export function pode(u: Usuario, s: Sessao, acao: Acao, tabela: NomeTabela, row?: Record<string, unknown>): boolean {
  const cargo = cargoEfetivo(u, s)

  if (cargo === 'admin') {
    // Painel T2C: só empresas e usuários donos; dados das empresas só entrando em modo suporte.
    return tabela === 'empresas' || tabela === 'usuarios' || (tabela === 'auditoria' && acao === 'ler')
  }

  if (tabela === 'auditoria') return acao === 'ler' && cargo !== 'vendedor'

  if (tabela === 'empresas') {
    if (acao === 'ler') return true
    return acao === 'editar' && cargo === 'dono'
  }

  if (tabela === 'usuarios') {
    if (acao === 'ler') return true
    if (cargo === 'dono') return !(acao === 'apagar' && row?.id === u.id)
    if (cargo === 'gerente') {
      if (row && row.cargo === 'dono') return false
      return !(acao === 'apagar' && row?.id === u.id)
    }
    // vendedor: só edita o próprio perfil
    return acao === 'editar' && row?.id === u.id
  }

  if (!dadosEmpresa.includes(tabela)) return false
  if (cargo === 'dono' || cargo === 'gerente') return true

  // vendedor
  if (acao === 'ler') return true
  if (acao === 'apagar') return false
  if (['produtos', 'movimentos', 'funis', 'configs'].includes(tabela)) return false
  if (tabela === 'conversas') return true // conversa é compartilhada: todos atendem
  if (acao === 'criar') {
    // vendedor só cria em nome dele (contato pode ficar sem responsável)
    const dono = row ? donoDaLinha(tabela, row) : u.id
    return dono === u.id || (tabela === 'contatos' && dono == null)
  } // assumir e responder conversas
  if (!row) return false
  const dono = donoDaLinha(tabela, row)
  return dono === u.id || dono == null
}

export const nomeCargo: Record<Cargo, string> = {
  admin: 'Equipe T2C',
  dono: 'Dono',
  gerente: 'Gerente',
  vendedor: 'Vendedor',
}
