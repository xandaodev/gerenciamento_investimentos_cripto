// Setup de todos os testes (vite.config.ts → test.setupFiles)
import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

import { usarAutenticacao } from '../api/cliente-http'
import '../formularios/zod'

afterEach(() => {
  cleanup()
  localStorage.clear()
  // nenhum teste herda a sessão ligada ao cliente HTTP por outro
  usarAutenticacao(null)
})
