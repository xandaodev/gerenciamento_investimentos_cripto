import { defineConfig, devices } from '@playwright/test'

// Teste ponta a ponta (decisão AH): um fluxo só (criar conta, entrar, a visão
// geral, recarregar, várias abas e sair), num Chromium de verdade, contra a stack
// do scripts/testar-stack.sh, que o roda com E2E=1 e passa o endereço do
// frontend em E2E_URL. Sem E2E_URL, usa a stack local (http://localhost:5173),
// mas cada execução cria uma conta de teste no banco dela: prefira a stack
// descartável do script.
//
// O endereço é "localhost", e não 127.0.0.1: é a origem do app em SESSAO_ORIGENS,
// e o Chromium aceita o cookie Secure da sessão em http://localhost.
export default defineConfig({
  testDir: 'e2e',
  // um fluxo que depende do anterior (a conta criada): em ordem, um por vez
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:5173',
    // o rastro (telas, rede, console) fica em test-results só quando falha
    trace: 'retain-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
