import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // No GitHub Pages o site fica em /brasfoot-clone/; localmente continua na raiz.
  base: process.env.GITHUB_PAGES ? '/brasfoot-clone/' : '/',
  // Usa a porta atribuída pelo ambiente (PORT) quando disponível; senão, padrão do Vite.
  server: {
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
  },
  preview: {
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
  },
})
