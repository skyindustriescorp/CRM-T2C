/**
 * Endereço de cada empresa: salvecrm.online/nome-da-empresa.
 * O primeiro pedaço do caminho é o "apelido" (slug) da empresa; o resto é a tela dentro dela.
 * Aberto direto do arquivo (dois cliques, file://), o endereço vai depois do # (index.html#/nome-da-empresa).
 */

/** Palavras que não podem virar apelido de empresa (ficam livres para páginas do sistema). */
export const RESERVADOS = new Set(['salve', 't2c', 'admin', 'api', 'app', 'www', 'login', 'entrar', 'sair', 'assets', 'static', 'suporte', 'ajuda', 'manual', 'termos', 'privacidade', 'cadastro', 'conta', 'painel', 'index', 'index.html', '404', '404.html'])

/** "Casa Aurora Móveis" -> "casa-aurora-moveis" */
export function gerarSlug(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
}

/** Devolve o erro em linguagem simples, ou null se o apelido serve. */
export function erroSlug(slug: string, usados: string[]): string | null {
  if (slug.length < 3) return 'Use pelo menos 3 letras ou números.'
  if (slug.length > 40) return 'Use no máximo 40 caracteres.'
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return 'Só letras minúsculas sem acento, números e hífen entre as palavras.'
  if (RESERVADOS.has(slug)) return 'Esse nome é reservado pelo sistema. Escolha outro.'
  if (usados.includes(slug)) return 'Já existe uma empresa com esse endereço.'
  return null
}

/** Sugere um apelido livre a partir do nome (acrescenta -2, -3... se já existir). */
export function slugLivre(nome: string, usados: string[]): string {
  const base = gerarSlug(nome) || 'empresa'
  let s = base.length < 3 ? `${base}-crm` : base
  let n = 2
  while (erroSlug(s, usados)) s = `${base}-${n++}`
  return s
}

export const modoArquivo = () => typeof location !== 'undefined' && location.protocol === 'file:'

/**
 * Pasta onde o sistema está publicado. No domínio próprio é a raiz ("").
 * No GitHub Pages de projeto (usuario.github.io/CRM-T2C/) é "/CRM-T2C".
 * Dá para forçar com VITE_PASTA na hora de gerar.
 */
export function pastaBase(): string {
  const forcada = import.meta.env.VITE_PASTA as string | undefined
  if (forcada != null) return forcada.replace(/\/+$/, '')
  if (typeof location === 'undefined' || modoArquivo()) return ''
  if (location.hostname.endsWith('.github.io')) {
    const p = location.pathname.split('/').filter(Boolean)[0]
    return p ? `/${p}` : ''
  }
  return ''
}

/** Caminho atual sem a pasta base (no modo arquivo, o que vem depois do #). */
export function caminhoAtual(): string {
  if (modoArquivo()) return location.hash.replace(/^#/, '') || '/'
  const base = pastaBase()
  const p = location.pathname
  return (base && p.startsWith(base) ? p.slice(base.length) : p) || '/'
}

/** Apelido da empresa no endereço atual, ou null na página inicial. */
export function slugDoEndereco(): string | null {
  const primeiro = caminhoAtual().split('/').filter(Boolean)[0]
  return primeiro ? decodeURIComponent(primeiro).toLowerCase() : null
}

/** Endereço completo para mandar ao cliente. */
export function linkEmpresa(slug: string): string {
  if (modoArquivo()) return `${location.href.split('#')[0]}#/${slug}`
  return `${location.origin}${pastaBase()}/${slug}`
}

/** Vai para outra empresa (ou para a página inicial, com null). Recarrega a página. */
export function irPara(slug: string | null, tela = '') {
  const destino = slug ? `/${slug}${tela}` : '/'
  if (modoArquivo()) {
    location.hash = destino
    location.reload()
  } else location.assign(`${pastaBase()}${destino}`)
}
