import { defineConfig } from 'vitest/config'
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
  // npm test: Vitest com jsdom e Testing Library (a configuração comum fica no
  // arquivo de setup). Os testes ficam ao lado do código, em *.test.ts(x)
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testes/configuracao.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    unstubGlobals: true,
    // o Vitest troca todo CSS por vazio; tokens.test.ts lê o tokens.css de verdade
    css: { include: [/tokens\.css/] },
  },
})
