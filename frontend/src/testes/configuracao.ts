// Setup de todos os testes (vite.config.ts → test.setupFiles)
import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

import { usarAutenticacao } from '../api/cliente-http'
import '../formularios/zod'

// O jsdom não tem o showModal() nem o close() do <dialog> (decisão AN). O
// substituto só liga e desliga o "open"; o foco e a camada de cima são do
// navegador e ficam para o teste no navegador de verdade
if (typeof HTMLDialogElement.prototype.showModal !== 'function') {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.open = true
  }
}
if (typeof HTMLDialogElement.prototype.close !== 'function') {
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false
    this.dispatchEvent(new Event('close'))
  }
}

// O jsdom não rola a página: o scrollTo dele só reclama ("Not implemented").
// A paginação das Transações volta ao topo; no teste, não faz nada
window.scrollTo = () => undefined

afterEach(() => {
  cleanup()
  localStorage.clear()
  // nenhum teste herda a sessão ligada ao cliente HTTP por outro
  usarAutenticacao(null)
})
