import type { Config, Contato, Funil, Negocio, Produto, StatusContato, StatusVenda, Usuario, Venda } from '../types'
import { dataExcel } from './planilha'

/** Regras de importação: reconhecer colunas, ler valores no jeito brasileiro, achar erros e repetidos. Sem tela e sem banco. */
export type TipoImportacao = 'contatos' | 'produtos' | 'vendas' | 'negocios'
export interface CampoImportacao {
  id: string
  t: string
  obrigatorio?: boolean
  /** nomes de coluna que os outros sistemas costumam usar */
  nomes: string[]
  exemplo: string[]
}

export const CAMPOS: Record<TipoImportacao, CampoImportacao[]> = {
  contatos: [
    { id: 'nome', t: 'Nome', obrigatorio: true, nomes: ['nome', 'nome completo', 'cliente', 'contato', 'razao social', 'nome fantasia', 'name', 'full name', 'nome do cliente'], exemplo: ['Ana Exemplo', 'Bruno Exemplo'] },
    { id: 'telefone', t: 'WhatsApp', nomes: ['whatsapp', 'telefone', 'celular', 'fone', 'tel', 'phone', 'numero de telefone', 'telefone 1', 'phone 1 value', 'mobile'], exemplo: ['(31) 99999-0001', '(31) 99999-0002'] },
    { id: 'email', t: 'E-mail', nomes: ['email', 'e mail', 'e mail 1 value', 'mail', 'correio eletronico'], exemplo: ['ana@exemplo.com', ''] },
    { id: 'cidade', t: 'Cidade', nomes: ['cidade', 'municipio', 'city', 'localidade'], exemplo: ['Belo Horizonte', 'Contagem'] },
    { id: 'origem', t: 'Origem', nomes: ['origem', 'canal de origem', 'como conheceu', 'fonte', 'source'], exemplo: ['Indicação', 'Instagram'] },
    { id: 'status', t: 'Situação', nomes: ['situacao', 'status', 'tipo', 'estagio'], exemplo: ['Cliente', 'Lead'] },
    { id: 'tags', t: 'Etiquetas', nomes: ['etiquetas', 'tags', 'marcadores', 'grupo', 'labels'], exemplo: ['VIP', ''] },
    { id: 'responsavel', t: 'Responsável', nomes: ['responsavel', 'vendedor', 'atendente', 'dono', 'owner'], exemplo: ['', ''] },
    { id: 'interesse', t: 'Interesse', nomes: ['interesse', 'produto de interesse', 'necessidade'], exemplo: ['Sofá retrátil', ''] },
    { id: 'observacoes', t: 'Observações', nomes: ['observacoes', 'observacao', 'obs', 'notas', 'anotacoes', 'notes', 'comentarios'], exemplo: ['Prefere contato à tarde', ''] },
    { id: 'criadoEm', t: 'Cliente desde', nomes: ['cliente desde', 'data de cadastro', 'cadastro', 'cadastrado em', 'data cadastro', 'criado em', 'created at', 'data'], exemplo: ['15/03/2026', '02/11/2026'] },
  ],
  produtos: [
    { id: 'nome', t: 'Produto', obrigatorio: true, nomes: ['produto', 'nome', 'nome do produto', 'descricao', 'item', 'servico', 'title', 'descricao do produto'], exemplo: ['Camiseta básica', 'Instalação'] },
    { id: 'sku', t: 'Código', nomes: ['codigo', 'sku', 'cod', 'referencia', 'ref', 'codigo do produto', 'codigo de barras', 'ean', 'gtin', 'id'], exemplo: ['CAM-001', 'SER-001'] },
    { id: 'categoria', t: 'Categoria', nomes: ['categoria', 'grupo', 'departamento', 'secao', 'linha', 'familia'], exemplo: ['Roupas', 'Serviços'] },
    { id: 'tipo', t: 'Tipo', nomes: ['tipo', 'produto ou servico'], exemplo: ['Produto', 'Serviço'] },
    { id: 'preco', t: 'Preço de venda', nomes: ['preco', 'preco de venda', 'valor', 'valor de venda', 'preco venda', 'venda', 'price', 'valor unitario', 'preco unitario'], exemplo: ['59,90', '150,00'] },
    { id: 'custo', t: 'Custo', nomes: ['custo', 'preco de custo', 'valor de custo', 'preco custo', 'compra', 'preco de compra', 'cost'], exemplo: ['28,00', '40,00'] },
    { id: 'estoque', t: 'Estoque', nomes: ['estoque', 'quantidade', 'qtd', 'saldo', 'estoque atual', 'quantidade em estoque', 'qtde', 'stock'], exemplo: ['40', ''] },
    { id: 'estoqueMinimo', t: 'Avisar quando chegar a', nomes: ['avisar quando chegar a', 'estoque minimo', 'minimo', 'min', 'ponto de reposicao'], exemplo: ['10', ''] },
  ],
  vendas: [
    { id: 'data', t: 'Data', obrigatorio: true, nomes: ['data', 'data da venda', 'data venda', 'emissao', 'data de emissao', 'date', 'data do pedido', 'dia'], exemplo: ['05/12/2026', '05/12/2026'] },
    { id: 'numero', t: 'Número da venda', nomes: ['numero da venda', 'numero', 'venda', 'pedido', 'n pedido', 'numero do pedido', 'no', 'n', 'nota', 'id'], exemplo: ['101', '101'] },
    { id: 'cliente', t: 'Cliente', nomes: ['cliente', 'nome do cliente', 'comprador', 'nome', 'contato', 'destinatario'], exemplo: ['Ana Exemplo', 'Ana Exemplo'] },
    { id: 'telefone', t: 'WhatsApp do cliente', nomes: ['whatsapp do cliente', 'whatsapp', 'telefone', 'celular', 'fone'], exemplo: ['(31) 99999-0001', '(31) 99999-0001'] },
    { id: 'produto', t: 'Produto', nomes: ['produto', 'item', 'descricao', 'nome do produto', 'servico'], exemplo: ['Camiseta básica', 'Boné'] },
    { id: 'quantidade', t: 'Quantidade', nomes: ['quantidade', 'qtd', 'qtde', 'pecas', 'quant'], exemplo: ['2', '1'] },
    { id: 'preco', t: 'Preço de cada', nomes: ['preco de cada', 'preco unitario', 'valor unitario', 'preco', 'unitario', 'vl unitario'], exemplo: ['59,90', '45,00'] },
    { id: 'total', t: 'Total da linha', nomes: ['total da linha', 'total', 'valor total', 'valor', 'valor da venda', 'subtotal', 'total da venda'], exemplo: ['119,80', '45,00'] },
    { id: 'desconto', t: 'Desconto', nomes: ['desconto', 'desc'], exemplo: ['', ''] },
    { id: 'vendedor', t: 'Vendedor', nomes: ['vendedor', 'vendedora', 'responsavel', 'atendente'], exemplo: ['', ''] },
    { id: 'pagamento', t: 'Pagamento', nomes: ['pagamento', 'forma de pagamento', 'meio de pagamento', 'forma pagamento'], exemplo: ['Pix', 'Pix'] },
    { id: 'canal', t: 'Canal', nomes: ['canal', 'canal de venda', 'origem'], exemplo: ['Loja', 'Loja'] },
    { id: 'status', t: 'Situação', nomes: ['situacao', 'status', 'pago'], exemplo: ['Paga', 'Paga'] },
  ],
  negocios: [
    { id: 'titulo', t: 'Negócio', obrigatorio: true, nomes: ['negocio', 'titulo', 'oportunidade', 'nome', 'nome do negocio', 'deal', 'assunto'], exemplo: ['Uniformes da equipe', 'Reforma da loja'] },
    { id: 'cliente', t: 'Cliente', nomes: ['cliente', 'contato', 'empresa', 'pessoa', 'nome do cliente'], exemplo: ['Ana Exemplo', 'Bruno Exemplo'] },
    { id: 'telefone', t: 'WhatsApp do cliente', nomes: ['whatsapp do cliente', 'whatsapp', 'telefone', 'celular'], exemplo: ['(31) 99999-0001', ''] },
    { id: 'valor', t: 'Valor', nomes: ['valor', 'valor do negocio', 'total', 'preco', 'amount'], exemplo: ['2.400,00', '8.000,00'] },
    { id: 'etapa', t: 'Etapa', nomes: ['etapa', 'fase', 'estagio', 'status', 'situacao', 'coluna'], exemplo: ['Novo lead', 'Proposta'] },
    { id: 'responsavel', t: 'Responsável', nomes: ['responsavel', 'vendedor', 'dono', 'proprietario'], exemplo: ['', ''] },
    { id: 'previsao', t: 'Previsão de fechamento', nomes: ['previsao de fechamento', 'previsao', 'data prevista', 'fechamento', 'data de fechamento'], exemplo: ['20/01/2027', ''] },
    { id: 'origem', t: 'Origem', nomes: ['origem', 'fonte', 'canal'], exemplo: ['Indicação', 'Site'] },
  ],
}

export const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Documento e cartão não entram no sistema (regra do projeto: sem dado sensível). */
export const colunaSensivel = (t: string) => /\b(cpf|cnpj|rg|cartao|cvv|senha|conta bancaria|doenca|diagnostico)\b/.test(normal(t))

/** Liga cada campo do sistema a uma coluna do arquivo. -1 = não tem. */
export function adivinhar(tipo: TipoImportacao, cab: string[]): Record<string, number> {
  const cols = cab.map((c) => (colunaSensivel(c) ? '' : normal(c)))
  const mapa: Record<string, number> = {}
  const usadas = new Set<number>()
  const tentar = (f: (col: string, nome: string) => boolean) => {
    for (const c of CAMPOS[tipo]) {
      if ((mapa[c.id] ?? -1) >= 0) continue
      for (const n of c.nomes) {
        const i = cols.findIndex((x, k) => x && !usadas.has(k) && f(x, n))
        if (i >= 0) {
          mapa[c.id] = i
          usadas.add(i)
          break
        }
      }
    }
  }
  tentar((x, n) => x === n)
  tentar((x, n) => n.length > 3 && (` ${x} `.includes(` ${n} `) || x.startsWith(n + ' ')))
  CAMPOS[tipo].forEach((c) => (mapa[c.id] ??= -1))
  return mapa
}

/* ---------- Valores ---------- */
export function lerNumero(s: string): number | null {
  let t = s.replace(/r\$|\s|\u00a0/gi, '')
  if (!t) return null
  const v = t.lastIndexOf(','), p = t.lastIndexOf('.')
  if (v >= 0 && p >= 0) t = v > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (v >= 0) t = (t.match(/,/g) ?? []).length > 1 ? t.replace(/,/g, '') : t.replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  return /^-?\d+(\.\d+)?$|^-?\.\d+$/.test(t) ? Number(t) : null
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export function lerData(s: string): string | null {
  const t = s.trim()
  let a = 0, m = 0, d = 0
  let r = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (r) [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else if ((r = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) {
    ;[d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])]
    if (m > 12 && d <= 12) [d, m] = [m, d]
    if (a < 100) a += 2000
  } else if ((r = normal(t).match(/^(\d{1,2}) (?:de )?([a-z]{3})[a-z]* (?:de )?(\d{4})/))) [d, m, a] = [Number(r[1]), MESES.indexOf(r[2]) + 1, Number(r[3])]
  else if (/^\d{5}([.,]\d+)?$/.test(t)) return dataExcel(Math.floor(Number(t.replace(',', '.'))))
  const x = new Date(Date.UTC(a, m - 1, d))
  if (a < 1950 || a > 2100 || x.getUTCMonth() !== m - 1 || x.getUTCDate() !== d) return null
  return x.toISOString().slice(0, 10)
}

export const digitos = (s: string) => {
  const d = s.replace(/\D/g, '').replace(/^0+/, '')
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d
}
export function telefoneBonito(s: string) {
  const d = digitos(s)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return s.trim()
}
const statusC = (s: string): StatusContato => {
  const t = normal(s)
  return /inativ|perdid|cancel/.test(t) ? 'inativo' : /client|ativo|compr|fidel/.test(t) ? 'cliente' : 'lead'
}
const statusV = (s: string): StatusVenda => {
  const t = normal(s)
  return /cancel|estorn|devolv/.test(t) ? 'cancelada' : /penden|abert|aguard|a receber|nao|fiado|atras/.test(t) ? 'pendente' : 'paga'
}

/* ---------- Preparar ---------- */
export interface Contexto {
  contatos: Contato[]
  produtos: Produto[]
  vendas: Venda[]
  negocios: Negocio[]
  usuarios: Usuario[]
  funil: Funil | undefined
  config: Config | undefined
  novoId: () => string
}
export interface LinhaImportada {
  /** número da linha no arquivo, contando o cabeçalho */
  n: number
  estado: 'novo' | 'repetido' | 'erro'
  rotulo: string
  aviso?: string
}
export interface Lote {
  criar: { contatos: Contato[]; produtos: Produto[]; vendas: Venda[]; negocios: Negocio[] }
  editar: { contatos: (Partial<Contato> & { id: string })[]; produtos: (Partial<Produto> & { id: string })[] }
  config: Partial<Pick<Config, 'origens' | 'tags' | 'categorias' | 'pagamentos'>>
}
export interface Preparo {
  linhas: LinhaImportada[]
  lote: Lote
  /** o que nasce junto, para avisar antes: clientes e produtos citados nas vendas */
  extras: { contatos: number; produtos: number }
}

const momento = (dia: string | null) => {
  const agora = new Date()
  if (!dia) return agora.toISOString()
  const d = new Date(`${dia}T12:00:00`)
  return (d > agora ? agora : d).toISOString()
}

export function preparar(tipo: TipoImportacao, linhas: string[][], mapa: Record<string, number>, ctx: Contexto, repetidos: 'atualizar' | 'pular'): Preparo {
  const v = (l: string[], id: string) => (mapa[id] >= 0 ? (l[mapa[id]] ?? '').trim() : '')
  const saida: LinhaImportada[] = []
  const lote: Lote = { criar: { contatos: [], produtos: [], vendas: [], negocios: [] }, editar: { contatos: [], produtos: [] }, config: {} }
  const extras = { contatos: 0, produtos: 0 }

  const listas = { origens: new Map<string, string>(), tags: new Map<string, string>(), categorias: new Map<string, string>(), pagamentos: new Map<string, string>() }
  type Lista = keyof typeof listas
  ;(Object.keys(listas) as Lista[]).forEach((k) => ctx.config?.[k].forEach((x) => listas[k].set(normal(x), x)))
  /** Usa o nome que já existe na lista; se for novo, entra na lista. */
  const daLista = (k: Lista, s: string) => {
    const c = normal(s)
    if (!c) return ''
    if (!listas[k].has(c)) {
      listas[k].set(c, s)
      lote.config[k] = [...(lote.config[k] ?? ctx.config?.[k] ?? []), s]
    }
    return listas[k].get(c)!
  }
  const pessoa = (s: string) => {
    const c = normal(s)
    if (!c) return null
    const ativos = ctx.usuarios.filter((u) => u.ativo)
    return (ativos.find((u) => normal(u.nome) === c || u.email.toLowerCase() === s.toLowerCase()) ?? (ativos.filter((u) => normal(u.nome).split(' ')[0] === c.split(' ')[0]).length === 1 ? ativos.find((u) => normal(u.nome).split(' ')[0] === c.split(' ')[0]) : undefined))?.id ?? null
  }

  // índices para achar repetidos sem varrer tudo a cada linha
  const porFone = new Map<string, Contato>(), porMail = new Map<string, Contato>(), porNome = new Map<string, Contato>()
  const viraram = new Set<string>() // leads que compraram
  const guardarC = (c: Contato) => {
    if (digitos(c.telefone).length >= 8) porFone.set(digitos(c.telefone), c)
    if (c.email) porMail.set(c.email.toLowerCase(), c)
    if (!porNome.has(normal(c.nome))) porNome.set(normal(c.nome), c)
  }
  ctx.contatos.forEach(guardarC)
  const porSku = new Map<string, Produto>(), porProd = new Map<string, Produto>()
  const guardarP = (p: Produto) => {
    if (p.sku) porSku.set(normal(p.sku), p)
    porProd.set(normal(p.nome), p)
  }
  ctx.produtos.forEach(guardarP)

  const novoContato = (x: Partial<Contato> & { nome: string }): Contato => {
    const em = x.criadoEm ?? momento(null)
    const c: Contato = { empresaId: '', telefone: '', email: '', cidade: '', origem: '', status: 'lead', tags: [], responsavelId: null, interesse: '', resumoIA: '', observacoes: '', ultimoContato: em, importado: true, ...x, id: ctx.novoId(), criadoEm: em }
    lote.criar.contatos.push(c)
    guardarC(c)
    return c
  }
  const novoProduto = (x: Partial<Produto> & { nome: string }): Produto => {
    const p: Produto = { empresaId: '', sku: '', categoria: '', tipo: 'produto', preco: 0, custo: 0, estoque: 0, estoqueMinimo: 0, ativo: true, ...x, id: ctx.novoId(), criadoEm: momento(null) }
    lote.criar.produtos.push(p)
    guardarP(p)
    return p
  }
  /** Cliente citado numa venda ou negócio: acha o que já existe ou cria. */
  const clienteDe = (nome: string, fone: string, comprou: boolean, em?: string) => {
    if (!nome && !fone) return null
    if (/^(consumidor|cliente balcao|balcao|avulso)( final)?$/.test(normal(nome))) return null
    const d = digitos(fone)
    const c = (d.length >= 8 ? porFone.get(d) : undefined) ?? porNome.get(normal(nome))
    if (c) {
      if (comprou && c.status === 'lead' && !viraram.has(c.id)) {
        viraram.add(c.id)
        if (ctx.contatos.includes(c)) lote.editar.contatos.push({ id: c.id, status: 'cliente' })
        else c.status = 'cliente'
      }
      return c.id
    }
    extras.contatos++
    return novoContato({ nome: nome || telefoneBonito(fone), telefone: fone ? telefoneBonito(fone) : '', status: comprou ? 'cliente' : 'lead', criadoEm: em }).id
  }

  if (tipo === 'contatos')
    linhas.forEach((l, i) => {
      const nome = v(l, 'nome'), fone = v(l, 'telefone').split(/[;/,]|:::/)[0].trim(), email = v(l, 'email').split(/[;,\s]/)[0].toLowerCase()
      const linha: LinhaImportada = { n: i + 2, estado: 'novo', rotulo: nome || fone || email || 'Linha sem nome' }
      saida.push(linha)
      if (!nome && !fone && !email) return Object.assign(linha, { estado: 'erro', aviso: 'Sem nome, telefone nem e-mail' })
      const avisos: string[] = []
      const mailOk = !email || /^\S+@\S+\.\S+$/.test(email)
      if (!mailOk) avisos.push('E-mail inválido, ficou em branco')
      if (fone && digitos(fone).length < 10) avisos.push('Telefone sem DDD')
      const em = v(l, 'criadoEm') ? lerData(v(l, 'criadoEm')) : null
      if (v(l, 'criadoEm') && !em) avisos.push('Data não entendida')
      const quem = v(l, 'responsavel')
      const resp = pessoa(quem)
      if (quem && !resp) avisos.push(`"${quem}" não está na equipe`)
      const dados: Partial<Contato> = {
        ...(nome && { nome }), ...(fone && { telefone: telefoneBonito(fone) }), ...(email && mailOk && { email }), ...(v(l, 'cidade') && { cidade: v(l, 'cidade') }), ...(v(l, 'origem') && { origem: daLista('origens', v(l, 'origem')) }),
        ...(v(l, 'status') && { status: statusC(v(l, 'status')) }), ...(v(l, 'tags') && { tags: [...new Set(v(l, 'tags').split(/[;,|]/).map((x) => daLista('tags', x.trim())).filter(Boolean))] }),
        ...(resp && { responsavelId: resp }), ...(v(l, 'interesse') && { interesse: v(l, 'interesse') }), ...(v(l, 'observacoes') && { observacoes: v(l, 'observacoes') }),
      }
      const d = digitos(fone)
      const ja = (d.length >= 8 ? porFone.get(d) : undefined) ?? (email && mailOk ? porMail.get(email) : undefined) ?? (!fone && !email ? porNome.get(normal(nome)) : undefined)
      if (ja) {
        const noArquivo = lote.criar.contatos.includes(ja)
        Object.assign(linha, { estado: 'repetido', aviso: noArquivo ? 'Aparece mais de uma vez no arquivo' : 'Já está no sistema' })
        if (!noArquivo && repetidos === 'atualizar') lote.editar.contatos.push({ id: ja.id, ...dados })
        return
      }
      if (avisos.length) linha.aviso = avisos.join('. ')
      novoContato({ ...dados, nome: nome || telefoneBonito(fone) || email, criadoEm: em ? momento(em) : undefined })
    })

  if (tipo === 'produtos')
    linhas.forEach((l, i) => {
      const nome = v(l, 'nome'), sku = v(l, 'sku')
      const linha: LinhaImportada = { n: i + 2, estado: 'novo', rotulo: nome || sku || 'Linha sem nome' }
      saida.push(linha)
      if (!nome) return Object.assign(linha, { estado: 'erro', aviso: 'Sem nome do produto' })
      const nums: Partial<Record<'preco' | 'custo' | 'estoque' | 'estoqueMinimo', number>> = {}
      for (const k of ['preco', 'custo', 'estoque', 'estoqueMinimo'] as const) {
        if (!v(l, k)) continue
        const n = lerNumero(v(l, k))
        if (n == null || (n < 0 && k !== 'estoque')) return Object.assign(linha, { estado: 'erro', aviso: `${CAMPOS.produtos.find((c) => c.id === k)!.t}: "${v(l, k)}" não é um número válido` })
        nums[k] = k === 'preco' || k === 'custo' ? n : Math.round(n)
      }
      const servico = /serv/.test(normal(v(l, 'tipo')))
      const dados: Partial<Produto> = { nome, ...(sku && { sku }), ...(v(l, 'categoria') && { categoria: daLista('categorias', v(l, 'categoria')) }), ...(v(l, 'tipo') && { tipo: servico ? 'servico' : 'produto' }), ...nums }
      const ja = (sku ? porSku.get(normal(sku)) : undefined) ?? porProd.get(normal(nome))
      if (ja) {
        const noArquivo = lote.criar.produtos.includes(ja)
        Object.assign(linha, { estado: 'repetido', aviso: noArquivo ? 'Aparece mais de uma vez no arquivo' : 'Já está no sistema' })
        if (!noArquivo && repetidos === 'atualizar') lote.editar.produtos.push({ id: ja.id, ...dados })
        return
      }
      if (nums.preco == null) linha.aviso = 'Sem preço, ficou zero'
      novoProduto({ ...dados, nome, categoria: dados.categoria ?? ctx.config?.categorias[0] ?? 'Geral' })
    })

  if (tipo === 'vendas') {
    const usados = new Set(ctx.vendas.map((x) => x.numero)), ja = new Set(ctx.vendas.map((x) => `${x.numero}|${x.data}`))
    let prox = Math.max(1000, ...ctx.vendas.map((x) => x.numero)) + 1
    const doArquivo = new Map<string, Venda>()
    linhas.forEach((l, i) => {
      const num = v(l, 'numero'), quem = v(l, 'cliente'), item = v(l, 'produto')
      const linha: LinhaImportada = { n: i + 2, estado: 'novo', rotulo: [num && `#${num.replace(/^#/, '')}`, quem || 'Consumidor', item].filter(Boolean).join(' · ') }
      saida.push(linha)
      const erro = (aviso: string) => Object.assign(linha, { estado: 'erro', aviso })
      const dia = lerData(v(l, 'data'))
      if (!dia) return erro(v(l, 'data') ? `Data "${v(l, 'data')}" não entendida` : 'Sem data')
      const qtd = v(l, 'quantidade') ? lerNumero(v(l, 'quantidade')) : 1
      if (!qtd || qtd <= 0) return erro(`Quantidade "${v(l, 'quantidade')}" inválida`)
      const cada = v(l, 'preco') ? lerNumero(v(l, 'preco')) : null, tot = v(l, 'total') ? lerNumero(v(l, 'total')) : null
      const preco = cada ?? (tot != null ? tot / qtd : null)
      if (preco == null || preco < 0) return erro('Sem preço nem total')
      const n = Number(num.replace(/\D/g, '')) || 0
      if (n && ja.has(`${n}|${dia}`)) return Object.assign(linha, { estado: 'repetido', aviso: 'Essa venda já está no sistema' })
      const avisos: string[] = []
      const vend = v(l, 'vendedor'), vendedorId = pessoa(vend)
      if (vend && !vendedorId) avisos.push(`"${vend}" não está na equipe, a venda ficou sem vendedor`)
      const em = momento(dia)
      const contatoId = clienteDe(quem, v(l, 'telefone'), true, em)
      const nomeP = item || 'Venda importada'
      let p = porProd.get(normal(nomeP)) ?? (item ? porSku.get(normal(item)) : undefined)
      if (!p) {
        extras.produtos++
        p = novoProduto({ nome: nomeP, preco: Math.round(preco * 100) / 100, tipo: item ? 'produto' : 'servico', categoria: ctx.config?.categorias[0] ?? 'Geral' })
      }
      const desconto = Math.max(0, lerNumero(v(l, 'desconto')) ?? 0)
      const chave = num ? `${num}|${dia}` : `linha ${i}`
      const aberta = doArquivo.get(chave)
      if (aberta) {
        aberta.itens.push({ produtoId: p.id, quantidade: qtd, preco })
        // o mesmo desconto repetido em cada linha da venda conta uma vez só
        if (desconto !== aberta.desconto) aberta.desconto += desconto
        linha.aviso = 'Outro item da mesma venda'
        return
      }
      let numero = n
      if (!numero || usados.has(numero)) {
        while (usados.has(prox)) prox++
        numero = prox
        if (n) avisos.push(`O número ${n} já existia, virou ${numero}`)
      }
      usados.add(numero)
      const venda: Venda = { id: ctx.novoId(), empresaId: '', numero, contatoId, vendedorId, itens: [{ produtoId: p.id, quantidade: qtd, preco }], desconto, pagamento: v(l, 'pagamento') ? daLista('pagamentos', v(l, 'pagamento')) : '', canal: v(l, 'canal') || 'Loja', status: statusV(v(l, 'status')), data: dia, criadoEm: em }
      doArquivo.set(chave, venda)
      lote.criar.vendas.push(venda)
      if (avisos.length) linha.aviso = avisos.join('. ')
    })
  }

  if (tipo === 'negocios') {
    const et = ctx.funil?.etapas ?? []
    const existe = new Set(ctx.negocios.map((x) => `${normal(x.titulo)}|${x.contatoId ?? ''}`))
    linhas.forEach((l, i) => {
      const titulo = v(l, 'titulo') || (v(l, 'cliente') && `Negócio de ${v(l, 'cliente')}`)
      const linha: LinhaImportada = { n: i + 2, estado: 'novo', rotulo: titulo || 'Linha sem nome' }
      saida.push(linha)
      if (!titulo) return Object.assign(linha, { estado: 'erro', aviso: 'Sem nome do negócio nem cliente' })
      if (!ctx.funil || !et.length) return Object.assign(linha, { estado: 'erro', aviso: 'Crie um funil antes, em Ajustes' })
      const valor = v(l, 'valor') ? lerNumero(v(l, 'valor')) : 0
      if (valor == null || valor < 0) return Object.assign(linha, { estado: 'erro', aviso: `Valor "${v(l, 'valor')}" não é um número válido` })
      const avisos: string[] = []
      const nomeE = normal(v(l, 'etapa'))
      const etapa = et.find((e) => normal(e.nome) === nomeE) ?? (/ganh|fechad|vendid|won/.test(nomeE) ? et.find((e) => e.tipo === 'ganho') : /perdid|lost|cancel/.test(nomeE) ? et.find((e) => e.tipo === 'perdido') : undefined) ?? et[0]
      if (nomeE && normal(etapa.nome) !== nomeE) avisos.push(`Etapa "${v(l, 'etapa')}" não existe, foi para ${etapa.nome}`)
      const quem = v(l, 'responsavel'), resp = pessoa(quem)
      if (quem && !resp) avisos.push(`"${quem}" não está na equipe`)
      const contatoId = clienteDe(v(l, 'cliente'), v(l, 'telefone'), etapa.tipo === 'ganho')
      const chave = `${normal(titulo)}|${contatoId ?? ''}`
      if (existe.has(chave)) return Object.assign(linha, { estado: 'repetido', aviso: 'Já está no funil' })
      existe.add(chave)
      const agora = momento(null)
      lote.criar.negocios.push({ id: ctx.novoId(), empresaId: '', funilId: ctx.funil.id, etapaId: etapa.id, titulo, contatoId, valor, responsavelId: resp, previsao: (v(l, 'previsao') && lerData(v(l, 'previsao'))) || '', origem: v(l, 'origem') ? daLista('origens', v(l, 'origem')) : '', motivoPerda: '', criadoEm: agora, atualizadoEm: agora })
      if (avisos.length) linha.aviso = avisos.join('. ')
    })
  }
  return { linhas: saida, lote, extras }
}
