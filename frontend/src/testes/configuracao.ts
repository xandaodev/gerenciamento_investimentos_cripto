// Setup de todos os testes (vite.config.ts → test.setupFiles)
import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

import '../formularios/zod'

afterEach(() => {
  cleanup()
  localStorage.clear()
})
