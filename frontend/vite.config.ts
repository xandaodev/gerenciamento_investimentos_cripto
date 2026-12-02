import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Em desenvolvimento (npm run dev), /api vai para a API local, como o Caddy faz
// no Compose e em produção: o front e a API ficam na mesma origem, sem CORS
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  build: {
    // sem source maps em produção: o código-fonte não vai para o navegador
    sourcemap: false,
  },
})
