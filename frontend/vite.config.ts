import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Em desenvolvimento (npm run dev), /api vai para a API local, como o Caddy faz
// no Compose e em produção: o front e a API ficam na mesma origem, sem CORS
export default defineConfig({
  plugins: [react()],
  server: {
    // só a 5173: é a origem que a sessão aceita (SESSAO_ORIGENS); noutra porta,
    // entrar daria 403. Ocupada (o container do frontend no ar), o Vite avisa
    port: 5173,
    strictPort: true,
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
    // fuso fixo: os horários na tela dependem do fuso de quem usa o app, e o
    // resultado dos testes não pode depender do da máquina (o CI roda em UTC)
    env: { TZ: 'America/Sao_Paulo' },
    restoreMocks: true,
    unstubGlobals: true,
    // o Vitest troca todo CSS por vazio; tokens.test.ts lê o tokens.css de verdade
    css: { include: [/tokens\.css/] },
  },
})
