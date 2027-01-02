import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Ícones da aba e do celular. No ar (Cloudflare) são arquivos na raiz do endereço;
 * na demonstração (arquivo único, pasta do GitHub Pages) o ícone vai dentro da página.
 */
const icones = (demo: boolean): Plugin => ({
  name: 'icones',
  transformIndexHtml: {
    order: 'post',
    handler: () => {
      const link = (attrs: Record<string, string>) => ({ tag: 'link', attrs, injectTo: 'head' as const })
      if (demo) return [link({ rel: 'icon', type: 'image/svg+xml', href: `data:image/svg+xml;base64,${readFileSync(new URL('./public/favicon.svg', import.meta.url)).toString('base64')}` })]
      return [
        link({ rel: 'icon', href: '/favicon.ico', sizes: '48x48' }),
        link({ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }),
        link({ rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }),
        link({ rel: 'manifest', href: '/site.webmanifest' }),
      ]
    },
  },
})

// Gera um único index.html (abre com dois cliques e serve no GitHub Pages).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), tailwindcss(), viteSingleFile(), icones(mode === 'demo')],
  build: { outDir: 'dist', assetsInlineLimit: 100_000_000 },
}))
