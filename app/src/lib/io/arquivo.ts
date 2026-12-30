export function salvarArquivo(blob: Blob, nome: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nome
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}

/** Abre a janela de impressão com o PDF já pronto. Onde o navegador não deixa, abre o PDF numa aba. */
export function imprimirPdf(blob: Blob) {
  const url = URL.createObjectURL(blob)
  document.getElementById('impressao')?.remove()
  if (matchMedia('(pointer: coarse)').matches) return void window.open(url, '_blank')
  const f = document.createElement('iframe')
  f.id = 'impressao'
  f.title = 'Impressão'
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0'
  f.onload = () => {
    try {
      f.contentWindow!.focus()
      f.contentWindow!.print()
    } catch {
      window.open(url, '_blank')
    }
  }
  f.src = url
  document.body.append(f)
}

export const nomeArquivo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
