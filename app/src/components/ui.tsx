import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { X, Search, Check, AlertTriangle, Sun, Moon } from 'lucide-react'
import { useTema } from '../lib/tema'
import { iniciais, partesDinheiro } from '../lib/format'
import { ErroPermissao } from '../lib/db'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/* ---------- Botões ---------- */
type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'
export function Botao({ variante = 'secundario', tamanho = 'md', icone, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamanho?: 'sm' | 'md'; icone?: ReactNode }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-[background,color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none',
        tamanho === 'sm' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm',
        variante === 'primario' && 'bg-acento text-sobre-acento hover:bg-acento-hover',
        variante === 'secundario' && 'bg-elevado text-texto hover:bg-suave border border-borda',
        variante === 'fantasma' && 'text-fraco hover:text-texto hover:bg-elevado',
        variante === 'perigo' && 'bg-perigo text-white hover:brightness-110',
        className,
      )}
    >
      {icone}
      {children}
    </button>
  )
}

export function BotaoIcone({ rotulo, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { rotulo: string }) {
  return (
    <button {...p} aria-label={rotulo} title={rotulo} className={cx('inline-grid size-8 place-items-center rounded-full text-fraco hover:text-texto hover:bg-suave transition-colors', className)}>
      {children}
    </button>
  )
}

/* ---------- Formulário ---------- */
const baseCampo = 'rounded-[10px] bg-fundo border border-borda px-3 text-sm text-texto placeholder:text-fraco2 outline-none transition-colors focus:border-acento disabled:opacity-50'

export function Campo({ rotulo, dica, erro, children, className }: { rotulo: string; dica?: string; erro?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId()
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] text-fraco">
        {rotulo}
      </label>
      {children(id)}
      {erro ? <p className="text-xs text-perigo-texto">{erro}</p> : dica ? <p className="text-xs text-fraco2">{dica}</p> : null}
    </div>
  )
}

const largura = (c?: string) => (c && /(^|\s)w-/.test(c) ? '' : 'w-full')
export function Entrada({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(baseCampo, largura(className), 'h-10', className)} />
}
export function Selecao({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cx(baseCampo, largura(className), 'h-10 pr-8 appearance-none bg-[url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23a39d93%27 stroke-width=%272.5%27><path d=%27m6 9 6 6 6-6%27/></svg>")] bg-no-repeat bg-[right_12px_center]', className)}>
      {children}
    </select>
  )
}
export function AreaTexto({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(baseCampo, 'w-full py-2.5 min-h-24 resize-y leading-relaxed', className)} />
}

export function Busca({ valor, onChange, placeholder = 'Buscar', className }: { valor: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <label className={cx('relative flex items-center', className)}>
      <Search className="absolute left-3 size-4 text-fraco2" aria-hidden />
      <input value={valor} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={cx(baseCampo, 'w-full h-10 pl-9 rounded-full bg-superficie')} />
    </label>
  )
}

/** Grupo de opções em pílula (filtros). */
export function Pilulas<T extends string>({ opcoes, valor, onChange, rotulo }: { opcoes: { v: T; t: ReactNode }[]; valor: T; onChange: (v: T) => void; rotulo: string }) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="inline-flex items-center gap-1 rounded-full bg-superficie border border-borda p-1">
      {opcoes.map((o) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={valor === o.v}
          onClick={() => onChange(o.v)}
          className={cx('h-8 rounded-full px-3 text-[13px] whitespace-nowrap transition-colors', valor === o.v ? 'bg-texto text-fundo font-medium' : 'text-fraco hover:text-texto')}
        >
          {o.t}
        </button>
      ))}
    </div>
  )
}

/* ---------- Superfícies ---------- */
export function Cartao({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...p} className={cx('rounded-cx bg-superficie border border-borda', className)}>
      {children}
    </div>
  )
}

export function TituloCartao({ children, acao }: { children: ReactNode; acao?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 pt-4 pb-3">
      <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{children}</h2>
      {acao}
    </div>
  )
}

/** Valor em reais com centavos menores e apagados. */
export function Dinheiro({ valor, className, centavos = true }: { valor: number; className?: string; centavos?: boolean }) {
  const p = partesDinheiro(valor)
  return (
    <span className={cx('tnum', className)}>
      {p.inteiro}
      {centavos && <span className="text-[0.55em] opacity-55 align-[0.35em] ml-[1px]">{p.centavos}</span>}
    </span>
  )
}

// Tons médios que leem bem com texto branco nos dois temas.
const cores = ['#1a6b4c', '#4f6b84', '#2a7d8c', '#8a6a3a', '#5e6b7a', '#a24a43', '#3b7a5a']
export function Avatar({ nome, tamanho = 32 }: { nome: string; tamanho?: number }) {
  let h = 0
  for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) | 0
  const cor = cores[Math.abs(h) % cores.length]
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-full font-semibold text-white"
      style={{ width: tamanho, height: tamanho, background: cor, fontSize: tamanho * 0.38 }}
    >
      {iniciais(nome)}
    </span>
  )
}

export type Tom = 'acento' | 'positivo' | 'aviso' | 'perigo' | 'neutro' | 'claro'
export function Etiqueta({ tom = 'neutro', children, ponto }: { tom?: Tom; children: ReactNode; ponto?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 h-6 text-xs font-medium whitespace-nowrap',
        tom === 'acento' && 'bg-acento-suave text-acento-texto',
        tom === 'positivo' && 'bg-positivo-suave text-positivo-texto',
        tom === 'aviso' && 'bg-aviso-suave text-aviso-texto',
        tom === 'perigo' && 'bg-perigo-suave text-perigo-texto',
        tom === 'neutro' && 'bg-suave text-fraco',
        tom === 'claro' && 'bg-texto text-fundo',
      )}
    >
      {ponto && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-2 py-16 px-6">
      <p className="font-serif italic text-3xl text-texto">{titulo}</p>
      {texto && <p className="text-sm text-fraco max-w-sm">{texto}</p>}
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  )
}

/* ---------- Modal e gaveta ---------- */
function useEsc(fechar: () => void) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [fechar])
}

export function Gaveta({ aberta, titulo, onFechar, children, rodape, largura = 520 }: { aberta: boolean; titulo: ReactNode; onFechar: () => void; children: ReactNode; rodape?: ReactNode; largura?: number }) {
  useEsc(onFechar)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (aberta) setTimeout(() => ref.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus(), 30)
  }, [aberta])
  if (!aberta) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60 anima-fundo" onClick={onFechar} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={typeof titulo === 'string' ? titulo : undefined} className="relative h-full w-full bg-superficie border-l border-borda flex flex-col anima-gaveta" style={{ maxWidth: largura }}>
        <div className="flex items-center justify-between gap-4 px-6 h-16 border-b border-borda shrink-0">
          <h2 className="text-base font-semibold truncate">{titulo}</h2>
          <BotaoIcone rotulo="Fechar" onClick={onFechar}>
            <X className="size-4" />
          </BotaoIcone>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {rodape && <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-borda shrink-0">{rodape}</div>}
      </div>
    </div>
  )
}

export function Modal({ aberto, titulo, onFechar, children, rodape }: { aberto: boolean; titulo: string; onFechar: () => void; children: ReactNode; rodape?: ReactNode }) {
  useEsc(onFechar)
  if (!aberto) return null
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div className="absolute inset-0 bg-black/65 anima-fundo" onClick={onFechar} />
      <div role="dialog" aria-modal="true" aria-label={titulo} className="relative w-full max-w-md rounded-cx bg-superficie border border-borda anima-entra">
        <div className="px-6 pt-5 pb-2">
          <h2 className="text-base font-semibold">{titulo}</h2>
        </div>
        <div className="px-6 pb-5 text-sm text-fraco">{children}</div>
        {rodape && <div className="flex justify-end gap-2 px-6 pb-5">{rodape}</div>}
      </div>
    </div>
  )
}

/* ---------- Avisos e confirmação ---------- */
type Aviso = { id: number; texto: string; tom: 'ok' | 'erro' }
type Confirmacao = { titulo: string; texto: string; botao: string; resolver: (ok: boolean) => void }
const AvisoCtx = createContext<{ avisar: (t: string, tom?: 'ok' | 'erro') => void; confirmar: (titulo: string, texto: string, botao?: string) => Promise<boolean>; tentar: (f: () => void, ok?: string) => boolean } | null>(null)

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const [conf, setConf] = useState<Confirmacao | null>(null)
  const avisar = useCallback((texto: string, tom: 'ok' | 'erro' = 'ok') => {
    const id = Date.now() + Math.random()
    setAvisos((a) => [...a, { id, texto, tom }])
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 3200)
  }, [])
  const confirmar = useCallback((titulo: string, texto: string, botao = 'Apagar') => new Promise<boolean>((resolver) => setConf({ titulo, texto, botao, resolver })), [])
  const tentar = useCallback(
    (f: () => void, ok?: string) => {
      try {
        f()
        if (ok) avisar(ok)
        return true
      } catch (e) {
        avisar(e instanceof ErroPermissao ? e.message : 'Não deu para salvar. Confira os campos e tente de novo.', 'erro')
        return false
      }
    },
    [avisar],
  )
  const fechar = (ok: boolean) => {
    conf?.resolver(ok)
    setConf(null)
  }
  return (
    <AvisoCtx.Provider value={{ avisar, confirmar, tentar }}>
      {children}
      <div aria-live="polite" className="fixed bottom-5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[70] flex flex-col items-center sm:items-end gap-2 pointer-events-none">
        {avisos.map((a) => (
          <div key={a.id} className={cx('anima-entra flex items-center gap-2 rounded-full px-4 h-10 text-sm font-medium shadow-[var(--sombra)]', a.tom === 'ok' ? 'bg-texto text-fundo' : 'bg-perigo text-white')}>
            {a.tom === 'ok' ? <Check className="size-4" /> : <AlertTriangle className="size-4" />}
            {a.texto}
          </div>
        ))}
      </div>
      <Modal
        aberto={!!conf}
        titulo={conf?.titulo ?? ''}
        onFechar={() => fechar(false)}
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => fechar(false)}>
              Cancelar
            </Botao>
            <Botao variante="perigo" onClick={() => fechar(true)} autoFocus>
              {conf?.botao}
            </Botao>
          </>
        }
      >
        {conf?.texto}
      </Modal>
    </AvisoCtx.Provider>
  )
}

export function useAvisos() {
  const c = useContext(AvisoCtx)
  if (!c) throw new Error('useAvisos fora do provider')
  return c
}

/* ---------- Cabeçalho de página ---------- */
export function Cabecalho({ titulo, descricao, acoes }: { titulo: string; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        <h1 className="font-display text-[clamp(26px,3.2vw,40px)] leading-[0.95] tracking-[-0.02em]">{titulo}</h1>
        {descricao && <p className="mt-2 text-sm text-fraco">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  )
}

/* ---------- Tabela ---------- */
export interface Coluna<T> {
  t: string
  r: (x: T) => ReactNode
  cls?: string
  ordenar?: (x: T) => string | number
}
export function Tabela<T extends { id: string }>({ dados, colunas, onLinha, vazio, porPagina = 25 }: { dados: T[]; colunas: Coluna<T>[]; onLinha?: (x: T) => void; vazio?: ReactNode; porPagina?: number }) {
  const [ord, setOrd] = useState<{ i: number; asc: boolean } | null>(null)
  const [pag, setPag] = useState(0)
  useEffect(() => setPag(0), [dados.length])
  let lista = dados
  if (ord && colunas[ord.i].ordenar) {
    const f = colunas[ord.i].ordenar!
    lista = [...dados].sort((a, b) => {
      const x = f(a), y = f(b)
      return (x < y ? -1 : x > y ? 1 : 0) * (ord.asc ? 1 : -1)
    })
  }
  const total = Math.ceil(lista.length / porPagina)
  const pagina = lista.slice(pag * porPagina, pag * porPagina + porPagina)
  if (!dados.length) return <>{vazio}</>
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[13px] text-fraco2 border-b border-borda">
              {colunas.map((c, i) => (
                <th key={c.t} className={cx('font-normal px-5 h-10', c.cls)} aria-sort={ord?.i === i ? (ord.asc ? 'ascending' : 'descending') : undefined}>
                  {c.ordenar ? (
                    <button className="hover:text-texto" onClick={() => setOrd((o) => ({ i, asc: o?.i === i ? !o.asc : false }))}>
                      {c.t}
                      {ord?.i === i ? (ord.asc ? ' ↑' : ' ↓') : ''}
                    </button>
                  ) : (
                    c.t
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pagina.map((x) => (
              <tr
                key={x.id}
                onClick={onLinha ? () => onLinha(x) : undefined}
                onKeyDown={onLinha ? (e) => e.key === 'Enter' && onLinha(x) : undefined}
                tabIndex={onLinha ? 0 : undefined}
                className={cx('border-b border-borda/60 last:border-0', onLinha && 'cursor-pointer hover:bg-elevado focus-visible:bg-elevado outline-none')}
              >
                {colunas.map((c) => (
                  <td key={c.t} className={cx('px-5 h-14', c.cls)}>
                    {c.r(x)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > 1 && (
        <div className="flex items-center justify-between px-5 py-3 text-[13px] text-fraco border-t border-borda">
          <span className="tnum">
            {pag * porPagina + 1}–{Math.min(lista.length, (pag + 1) * porPagina)} de {lista.length}
          </span>
          <div className="flex gap-1">
            <Botao tamanho="sm" variante="fantasma" disabled={pag === 0} onClick={() => setPag(pag - 1)}>
              Anterior
            </Botao>
            <Botao tamanho="sm" variante="fantasma" disabled={pag >= total - 1} onClick={() => setPag(pag + 1)}>
              Próxima
            </Botao>
          </div>
        </div>
      )}
    </div>
  )
}

/** Seletor de várias tags. */
export function SeletorTags({ opcoes, valor, onChange }: { opcoes: string[]; valor: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opcoes.map((t) => {
        const on = valor.includes(t)
        return (
          <button
            type="button"
            key={t}
            aria-pressed={on}
            onClick={() => onChange(on ? valor.filter((x) => x !== t) : [...valor, t])}
            className={cx('h-7 rounded-full px-3 text-xs border transition-colors', on ? 'bg-acento text-sobre-acento border-acento font-medium' : 'border-borda text-fraco hover:text-texto')}
          >
            {t}
          </button>
        )
      })}
    </div>
  )
}

/** Botão dia/noite. Fica fixo no topo de todas as telas. */
export function BotaoTema({ className }: { className?: string }) {
  const { tema, alternar } = useTema()
  const claro = tema === 'claro'
  return (
    <button
      onClick={alternar}
      aria-label={claro ? 'Mudar para o modo noite' : 'Mudar para o modo dia'}
      title={claro ? 'Modo noite' : 'Modo dia'}
      className={cx('inline-grid size-10 place-items-center rounded-full border border-borda bg-superficie text-fraco hover:text-texto transition-colors', className)}
    >
      {claro ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
    </button>
  )
}
