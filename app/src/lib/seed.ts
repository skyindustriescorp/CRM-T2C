import type { Contato, Conversa, Empresa, Funil, Mensagem, Movimento, Negocio, Produto, Tabelas, Tarefa, Usuario, Venda, Config, NomeTabela } from './types'
import { hashSenha } from './hash'

// Dados FICTÍCIOS de demonstração. Nenhuma pessoa ou empresa real.
// Senha de todos os usuários de exemplo: demo123

type Banco = { [K in NomeTabela]: Tabelas[K][] }

function prng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const NOMES = ['Ana', 'Bruno', 'Camila', 'Daniel', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João', 'Larissa', 'Lucas', 'Mariana', 'Mateus', 'Natália', 'Otávio', 'Patrícia', 'Rafael', 'Renata', 'Samuel', 'Tatiane', 'Vinícius', 'Yasmin', 'André', 'Beatriz', 'Caio', 'Débora', 'Elias', 'Fernanda', 'Gustavo', 'Helô', 'Igor', 'Jéssica', 'Kauã', 'Letícia', 'Marcelo', 'Nicole', 'Pedro', 'Rebeca', 'Sérgio', 'Talita', 'Vitor', 'Alice', 'Heitor', 'Laura', 'Miguel', 'Sofia', 'Arthur', 'Valentina', 'Davi']
const SOBRENOMES = ['Silva', 'Souza', 'Oliveira', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Lima', 'Araújo', 'Fernandes', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Ribeiro', 'Barbosa', 'Moreira', 'Teixeira', 'Cardoso', 'Mendes', 'Freitas', 'Dias', 'Castro', 'Campos', 'Pinto', 'Vieira', 'Monteiro', 'Duarte', 'Moura']

interface Perfil {
  empresa: Omit<Empresa, 'id' | 'criadoEm'>
  dominio: string
  ddd: string
  cidades: string[]
  equipe: { nome: string; cargo: Usuario['cargo']; meta: number; comissao: number }[]
  produtos: Omit<Produto, 'id' | 'empresaId' | 'criadoEm' | 'ativo' | 'sku'>[]
  funis: { nome: string; etapas: [string, Funil['etapas'][number]['tipo']][] }[]
  origens: string[]
  tags: string[]
  pagamentos: string[]
  motivosPerda: string[]
  interesses: string[]
  perguntas: string[]
  respostasBot: string[]
  tarefas: string[]
}

const PERFIS: Perfil[] = [
  {
    empresa: { nome: 'Casa Aurora Móveis', slug: 'casa-aurora', segmento: 'Móveis e decoração', cidade: 'Belo Horizonte, MG', plano: 'Completo', ativo: true, whatsapp: '(31) 99000-0001' },
    dominio: 'aurora.demo',
    ddd: '31',
    cidades: ['Belo Horizonte', 'Contagem', 'Nova Lima', 'Betim', 'Sabará', 'Lagoa Santa'],
    equipe: [
      { nome: 'Marina Couto', cargo: 'dono', meta: 0, comissao: 0 },
      { nome: 'Rafael Lima', cargo: 'gerente', meta: 90000, comissao: 1.5 },
      { nome: 'Bianca Rocha', cargo: 'vendedor', meta: 80000, comissao: 3 },
      { nome: 'Diego Alves', cargo: 'vendedor', meta: 75000, comissao: 3 },
      { nome: 'Lívia Santos', cargo: 'vendedor', meta: 70000, comissao: 3 },
    ],
    produtos: [
      { nome: 'Sofá retrátil Lume 3 lugares', categoria: 'Sala', tipo: 'produto', preco: 3890, custo: 2140, estoque: 7, estoqueMinimo: 3 },
      { nome: 'Sofá de canto Vale', categoria: 'Sala', tipo: 'produto', preco: 5490, custo: 3200, estoque: 2, estoqueMinimo: 2 },
      { nome: 'Rack Nogal 1,80 m', categoria: 'Sala', tipo: 'produto', preco: 1290, custo: 610, estoque: 14, estoqueMinimo: 4 },
      { nome: 'Poltrona Brisa', categoria: 'Sala', tipo: 'produto', preco: 1150, custo: 540, estoque: 9, estoqueMinimo: 3 },
      { nome: 'Mesa de jantar Cedro 6 lugares', categoria: 'Jantar', tipo: 'produto', preco: 2790, custo: 1480, estoque: 5, estoqueMinimo: 2 },
      { nome: 'Cadeira Trama (unidade)', categoria: 'Jantar', tipo: 'produto', preco: 389, custo: 170, estoque: 48, estoqueMinimo: 12 },
      { nome: 'Buffet Atlas', categoria: 'Jantar', tipo: 'produto', preco: 2190, custo: 1090, estoque: 0, estoqueMinimo: 2 },
      { nome: 'Cama box queen Repouso', categoria: 'Quarto', tipo: 'produto', preco: 2490, custo: 1320, estoque: 11, estoqueMinimo: 4 },
      { nome: 'Guarda-roupa Serra 6 portas', categoria: 'Quarto', tipo: 'produto', preco: 3350, custo: 1890, estoque: 3, estoqueMinimo: 2 },
      { nome: 'Cômoda Pátio', categoria: 'Quarto', tipo: 'produto', preco: 990, custo: 470, estoque: 1, estoqueMinimo: 3 },
      { nome: 'Escrivaninha Foco', categoria: 'Escritório', tipo: 'produto', preco: 780, custo: 350, estoque: 16, estoqueMinimo: 4 },
      { nome: 'Cadeira Ergo Pro', categoria: 'Escritório', tipo: 'produto', preco: 1390, custo: 720, estoque: 6, estoqueMinimo: 3 },
      { nome: 'Tapete Duna 2x2,5 m', categoria: 'Decoração', tipo: 'produto', preco: 690, custo: 280, estoque: 21, estoqueMinimo: 5 },
      { nome: 'Luminária Arco', categoria: 'Decoração', tipo: 'produto', preco: 540, custo: 230, estoque: 0, estoqueMinimo: 3 },
      { nome: 'Montagem em casa', categoria: 'Serviços', tipo: 'servico', preco: 180, custo: 60, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Projeto sob medida', categoria: 'Serviços', tipo: 'servico', preco: 450, custo: 120, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Frete região metropolitana', categoria: 'Serviços', tipo: 'servico', preco: 120, custo: 70, estoque: 0, estoqueMinimo: 0 },
    ],
    funis: [
      { nome: 'Vendas loja', etapas: [['Novo lead', 'aberta'], ['Qualificado', 'aberta'], ['Orçamento enviado', 'aberta'], ['Negociação', 'aberta'], ['Ganho', 'ganho'], ['Perdido', 'perdido']] },
      { nome: 'Projetos sob medida', etapas: [['Briefing', 'aberta'], ['Medição', 'aberta'], ['Orçamento', 'aberta'], ['Produção', 'aberta'], ['Entregue', 'ganho'], ['Cancelado', 'perdido']] },
    ],
    origens: ['WhatsApp', 'Instagram', 'Indicação', 'Loja física', 'Site', 'Anúncio Meta'],
    tags: ['Mudança', 'Casa nova', 'Recompra', 'Arquiteto', 'Parcelado', 'Urgente', 'VIP'],
    pagamentos: ['Pix', 'Cartão de crédito', 'Boleto', 'Dinheiro', 'Crediário'],
    motivosPerda: ['Preço', 'Prazo de entrega', 'Comprou no concorrente', 'Desistiu', 'Sem resposta'],
    interesses: ['sofá retrátil', 'mesa de jantar', 'cama box queen', 'guarda-roupa', 'móveis para escritório', 'projeto sob medida para cozinha', 'rack e painel', 'cadeiras de jantar'],
    perguntas: ['Oi! Vocês têm sofá retrátil em pronta entrega?', 'Qual o prazo de entrega para Contagem?', 'Dá pra parcelar em 10x?', 'Vocês fazem montagem?', 'Queria um orçamento de cozinha planejada', 'Tem a mesa Cedro em outra cor?', 'Boa tarde, ainda tem a cadeira Ergo?'],
    respostasBot: ['Oi! Sou a assistente da Casa Aurora. Temos sim, em 3 cores. Quer ver as fotos?', 'Para a região metropolitana entregamos em até 7 dias úteis.', 'Parcelamos em até 10x sem juros no cartão.', 'Fazemos! A montagem em casa custa R$ 180.', 'Vou chamar um consultor para entender seu projeto.'],
    tarefas: ['Ligar para confirmar medidas', 'Enviar fotos do tecido', 'Retornar orçamento', 'Confirmar entrega', 'Pós-venda: perguntar se gostou', 'Agendar visita técnica', 'Mandar proposta revisada'],
  },
  {
    empresa: { nome: 'Vértice Academia', slug: 'vertice-academia', segmento: 'Academia e bem-estar', cidade: 'Campinas, SP', plano: 'Profissional', ativo: true, whatsapp: '(19) 99000-0002' },
    dominio: 'vertice.demo',
    ddd: '19',
    cidades: ['Campinas', 'Valinhos', 'Sumaré', 'Hortolândia', 'Paulínia'],
    equipe: [
      { nome: 'Carlos Mendes', cargo: 'dono', meta: 0, comissao: 0 },
      { nome: 'Paula Reis', cargo: 'gerente', meta: 12000, comissao: 2 },
      { nome: 'Thiago Nunes', cargo: 'vendedor', meta: 9000, comissao: 5 },
      { nome: 'Júlia Freitas', cargo: 'vendedor', meta: 8000, comissao: 5 },
    ],
    produtos: [
      { nome: 'Plano mensal', categoria: 'Planos', tipo: 'servico', preco: 129, custo: 30, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Plano trimestral', categoria: 'Planos', tipo: 'servico', preco: 339, custo: 80, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Plano anual', categoria: 'Planos', tipo: 'servico', preco: 1188, custo: 280, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Personal (pacote 8 aulas)', categoria: 'Serviços', tipo: 'servico', preco: 560, custo: 320, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Avaliação física', categoria: 'Serviços', tipo: 'servico', preco: 90, custo: 20, estoque: 0, estoqueMinimo: 0 },
      { nome: 'Whey 900 g', categoria: 'Loja', tipo: 'produto', preco: 159, custo: 92, estoque: 23, estoqueMinimo: 8 },
      { nome: 'Creatina 300 g', categoria: 'Loja', tipo: 'produto', preco: 99, custo: 48, estoque: 4, estoqueMinimo: 6 },
      { nome: 'Camiseta dry Vértice', categoria: 'Loja', tipo: 'produto', preco: 69, custo: 24, estoque: 37, estoqueMinimo: 10 },
      { nome: 'Garrafa térmica 1 L', categoria: 'Loja', tipo: 'produto', preco: 79, custo: 31, estoque: 0, estoqueMinimo: 5 },
      { nome: 'Luva de treino', categoria: 'Loja', tipo: 'produto', preco: 59, custo: 21, estoque: 12, estoqueMinimo: 5 },
    ],
    funis: [{ nome: 'Matrículas', etapas: [['Interessado', 'aberta'], ['Aula experimental', 'aberta'], ['Proposta', 'aberta'], ['Matriculado', 'ganho'], ['Desistiu', 'perdido']] }],
    origens: ['WhatsApp', 'Instagram', 'Indicação', 'Passou na frente', 'Google', 'Gympass'],
    tags: ['Emagrecimento', 'Hipertrofia', 'Iniciante', 'Volta aos treinos', 'Manhã', 'Noite'],
    pagamentos: ['Pix', 'Cartão de crédito', 'Débito recorrente', 'Dinheiro'],
    motivosPerda: ['Preço', 'Horário', 'Distância', 'Desistiu', 'Sem resposta'],
    interesses: ['plano anual', 'plano mensal', 'personal trainer', 'aula experimental', 'plano trimestral', 'suplementos'],
    perguntas: ['Oi, quanto custa o plano mensal?', 'Vocês abrem domingo?', 'Posso fazer uma aula experimental?', 'Tem personal pela manhã?', 'Aceitam Gympass?'],
    respostasBot: ['Oi! Aqui é a assistente da Vértice. O plano mensal sai por R$ 129.', 'Abrimos domingo das 8h às 13h.', 'Pode sim! Qual dia fica melhor para você?', 'Temos personal das 6h às 11h. Quer agendar?'],
    tarefas: ['Confirmar aula experimental', 'Ligar para renovar plano', 'Enviar tabela de planos', 'Agendar avaliação física', 'Follow-up de matrícula'],
  },
]

const DIA = 86400000

export function gerarSeed(): Banco {
  const r = prng(20261221)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const int = (a: number, b: number) => Math.floor(a + r() * (b - a + 1))
  const agora = Date.now()
  const iso = (diasAtras: number, horas = 0) => new Date(agora - diasAtras * DIA - horas * 3600000).toISOString()
  let seq = 0
  const id = (p: string) => `${p}${(++seq).toString(36)}${Math.floor(r() * 1e6).toString(36)}`
  const senha = hashSenha('demo123')

  const b: Banco = { empresas: [], usuarios: [], contatos: [], funis: [], negocios: [], produtos: [], movimentos: [], vendas: [], conversas: [], tarefas: [], auditoria: [], configs: [] }

  b.usuarios.push({ id: 'u-t2c', empresaId: null, nome: 'Equipe T2C', email: 'admin@t2c.demo', senhaHash: senha, cargo: 'admin', telefone: '', metaMensal: 0, comissao: 0, ativo: true, criadoEm: iso(200) })

  PERFIS.forEach((p, idx) => {
    const emp: Empresa = { ...p.empresa, id: `emp-${idx + 1}`, criadoEm: iso(190 - idx * 20) }
    b.empresas.push(emp)
    const E = emp.id

    const equipe: Usuario[] = p.equipe.map((m) => ({
      id: id('u'),
      empresaId: E,
      nome: m.nome,
      email: `${m.nome.split(' ')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}@${p.dominio}`,
      senhaHash: senha,
      cargo: m.cargo,
      telefone: `(${p.ddd}) 9${int(8000, 9999)}-${int(1000, 9999)}`,
      metaMensal: m.meta,
      comissao: m.comissao,
      ativo: true,
      criadoEm: iso(180),
    }))
    b.usuarios.push(...equipe)
    const vendedores = equipe.filter((u) => u.cargo !== 'dono')

    b.configs.push({ id: id('cfg'), empresaId: E, origens: p.origens, tags: p.tags, categorias: [...new Set(p.produtos.map((x) => x.categoria))], pagamentos: p.pagamentos, motivosPerda: p.motivosPerda } satisfies Config)

    const produtos: Produto[] = p.produtos.map((x, i) => ({ ...x, id: id('p'), empresaId: E, sku: `${p.dominio.slice(0, 3).toUpperCase()}-${String(101 + i)}`, ativo: true, criadoEm: iso(180) }))
    b.produtos.push(...produtos)
    produtos.filter((x) => x.tipo === 'produto').forEach((x) => {
      b.movimentos.push({ id: id('m'), empresaId: E, produtoId: x.id, tipo: 'entrada', quantidade: x.estoque + int(4, 20), motivo: 'Estoque inicial', usuarioId: equipe[0].id, criadoEm: iso(178) } satisfies Movimento)
    })

    // Contatos
    const nContatos = idx === 0 ? 140 : 110
    const contatos: Contato[] = []
    for (let i = 0; i < nContatos; i++) {
      const nome = `${pick(NOMES)} ${pick(SOBRENOMES)}`
      const criado = int(0, 175)
      const interesse = pick(p.interesses)
      const status = r() < 0.45 ? 'cliente' : r() < 0.85 ? 'lead' : 'inativo'
      const origem = pick(p.origens)
      contatos.push({
        id: id('c'),
        empresaId: E,
        nome,
        telefone: `(${p.ddd}) 9${int(8000, 9999)}-${int(1000, 9999)}`,
        email: r() < 0.7 ? `${nome.split(' ')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}.${int(10, 99)}@email.demo` : '',
        cidade: pick(p.cidades),
        origem,
        status,
        tags: r() < 0.6 ? [pick(p.tags)].concat(r() < 0.3 ? [pick(p.tags)] : []).filter((v, k, a) => a.indexOf(v) === k) : [],
        responsavelId: pick(vendedores).id,
        interesse,
        resumoIA:
          origem === 'WhatsApp'
            ? `Chegou pelo WhatsApp perguntando sobre ${interesse}. ${pick(['Quer fechar ainda este mês.', 'Comparando preços com outra loja.', 'Pediu condições de parcelamento.', 'Pediu para retornar no fim de semana.', 'Gostou do atendimento e pediu fotos.'])}`
            : '',
        observacoes: '',
        criadoEm: iso(criado, int(0, 10)),
        ultimoContato: iso(Math.max(0, criado - int(0, 20)), int(0, 10)),
      })
    }
    b.contatos.push(...contatos)

    // Funis e negócios
    p.funis.forEach((f, fi) => {
      const funil: Funil = { id: id('f'), empresaId: E, nome: f.nome, etapas: f.etapas.map(([nome, tipo]) => ({ id: id('e'), nome, tipo })) }
      b.funis.push(funil)
      const n = fi === 0 ? 70 : 22
      for (let i = 0; i < n; i++) {
        const c = pick(contatos)
        const pesos = funil.etapas.map((e) => (e.tipo === 'ganho' ? 1.3 : e.tipo === 'perdido' ? 0.8 : 1.6))
        let alvo = r() * pesos.reduce((s, v) => s + v, 0)
        let etapa = funil.etapas[0]
        for (let k = 0; k < pesos.length; k++) {
          alvo -= pesos[k]
          if (alvo <= 0) {
            etapa = funil.etapas[k]
            break
          }
        }
        const criado = int(0, 120)
        const prod = pick(produtos)
        b.negocios.push({
          id: id('n'),
          empresaId: E,
          funilId: funil.id,
          etapaId: etapa.id,
          titulo: `${prod.nome} para ${c.nome.split(' ')[0]}`,
          contatoId: c.id,
          valor: Math.round(prod.preco * (prod.tipo === 'servico' ? int(1, 3) : int(1, 4)) * (fi === 1 ? 4 : 1)),
          responsavelId: c.responsavelId,
          previsao: new Date(agora + int(-10, 40) * DIA).toISOString().slice(0, 10),
          origem: c.origem,
          motivoPerda: etapa.tipo === 'perdido' ? pick(p.motivosPerda) : '',
          criadoEm: iso(criado),
          atualizadoEm: iso(Math.max(0, criado - int(0, 15))),
        } satisfies Negocio)
      }
    })

    // Vendas (180 dias, com tendência de alta)
    let numero = 1000
    const nVendas = idx === 0 ? 260 : 320
    const vendas: Venda[] = []
    for (let i = 0; i < nVendas; i++) {
      const dias = Math.floor(Math.pow(r(), 1.25) * 180)
      const itens = Array.from({ length: r() < 0.6 ? 1 : int(2, 3) }, () => {
        const pr = pick(produtos)
        return { produtoId: pr.id, quantidade: pr.tipo === 'servico' ? 1 : int(1, pr.categoria === 'Jantar' ? 6 : 2), preco: pr.preco }
      })
      const c = pick(contatos.filter((x) => x.status !== 'lead'))
      const st = r()
      vendas.push({
        id: id('v'),
        empresaId: E,
        numero: ++numero,
        contatoId: c?.id ?? null,
        vendedorId: pick(vendedores).id,
        itens,
        desconto: r() < 0.3 ? int(1, 10) * 10 : 0,
        pagamento: pick(p.pagamentos),
        canal: pick(['WhatsApp', 'WhatsApp', 'Loja', 'Instagram', 'Telefone']),
        status: st < 0.84 ? 'paga' : st < 0.95 ? 'pendente' : 'cancelada',
        data: iso(dias, int(0, 9)).slice(0, 10),
        criadoEm: iso(dias, int(0, 9)),
      })
    }
    vendas.sort((a, z) => z.criadoEm.localeCompare(a.criadoEm))
    // numeração em ordem de data
    ;[...vendas].reverse().forEach((v, k) => (v.numero = 1001 + k))
    b.vendas.push(...vendas)

    // Conversas (o que o chatbot vai alimentar no futuro)
    const nConv = idx === 0 ? 22 : 16
    for (let i = 0; i < nConv; i++) {
      const c = contatos[i * 3]
      const horas = i * 3 + int(0, 2)
      const msgs: Mensagem[] = []
      const t0 = agora - horas * 3600000 - 40 * 60000
      const add = (de: Mensagem['de'], texto: string, min: number, autorId: string | null = null) => msgs.push({ id: id('msg'), de, texto, em: new Date(t0 + min * 60000).toISOString(), autorId })
      add('cliente', pick(p.perguntas), 0)
      add('bot', pick(p.respostasBot), 1)
      const status: Conversa['status'] = i < 4 ? 'aguardando' : i < 9 ? 'bot' : i < 15 ? 'humano' : 'encerrada'
      let atendente: string | null = null
      if (status !== 'bot') {
        add('cliente', pick(['Quero falar com uma pessoa, por favor.', 'Pode me passar mais detalhes?', 'Consegue um desconto?', 'Fechado, como faço o pagamento?']), 4)
        if (status === 'aguardando') add('bot', 'Certo! Já chamei alguém da equipe, só um instante.', 5)
      }
      if (status === 'humano' || status === 'encerrada') {
        atendente = pick(vendedores).id
        const nomeAt = b.usuarios.find((u) => u.id === atendente)!.nome.split(' ')[0]
        add('atendente', `Oi, ${c.nome.split(' ')[0]}! Aqui é ${nomeAt}. Vou te ajudar com isso.`, 9, atendente)
        add('cliente', pick(['Perfeito, obrigado!', 'Pode me mandar o orçamento?', 'Ótimo, fico no aguardo.']), 14)
        if (status === 'encerrada') add('atendente', 'Combinado! Qualquer coisa é só chamar.', 20, atendente)
      }
      b.conversas.push({
        id: id('cv'),
        empresaId: E,
        contatoId: c.id,
        status,
        atendenteId: atendente,
        naoLidas: status === 'aguardando' ? int(1, 3) : status === 'bot' && r() < 0.4 ? 1 : 0,
        mensagens: msgs,
        atualizadaEm: msgs[msgs.length - 1].em,
        criadoEm: msgs[0].em,
      })
    }

    // Tarefas
    for (let i = 0; i < 26; i++) {
      const c = pick(contatos)
      const venc = int(-6, 14)
      b.tarefas.push({
        id: id('t'),
        empresaId: E,
        titulo: `${pick(p.tarefas)}: ${c.nome.split(' ')[0]}`,
        contatoId: c.id,
        responsavelId: c.responsavelId,
        vence: new Date(agora + venc * DIA).toISOString().slice(0, 10),
        prioridade: pick(['baixa', 'media', 'media', 'alta']),
        feita: venc < -2 ? r() < 0.8 : r() < 0.15,
        criadoEm: iso(int(1, 30)),
      } satisfies Tarefa)
    }
  })

  return b
}
