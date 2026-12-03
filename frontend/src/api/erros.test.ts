import { describe, expect, it } from 'vitest'

import { ErroDaApi } from './cliente-http'
import {
  MENSAGEM_GENERICA,
  MENSAGEM_SEM_CONEXAO,
  MENSAGEM_SEM_RESPOSTA,
  codigoParaSuporte,
  deveRepetirConsulta,
  mensagemDoErro,
} from './erros'

function erroDaApi(status: number, detail?: string): ErroDaApi {
  return new ErroDaApi(status, detail === undefined ? null : { status, detail }, 'req-123')
}

describe('mensagemDoErro', () => {
  it('prefere o detail do ProblemDetail', () => {
    expect(mensagemDoErro(erroDaApi(400, 'Saldo insuficiente para a venda.'))).toBe('Saldo insuficiente para a venda.')
  })

  it('usa uma mensagem pelo status quando não há detail', () => {
    expect(mensagemDoErro(erroDaApi(429))).toMatch(/Muitas tentativas/)
    expect(mensagemDoErro(erroDaApi(503))).toMatch(/indisponível/)
    expect(mensagemDoErro(erroDaApi(500))).toBe(MENSAGEM_GENERICA)
    expect(mensagemDoErro(erroDaApi(418, '   '))).toBe(MENSAGEM_GENERICA)
  })

  it('trata falha do fetch como falta de conexão', () => {
    expect(mensagemDoErro(new TypeError('Failed to fetch'))).toBe(MENSAGEM_SEM_CONEXAO)
    expect(mensagemDoErro(new Error('outra coisa'))).toBe(MENSAGEM_GENERICA)
  })

  it('avisa quando o prazo de uma chamada acabou', () => {
    expect(mensagemDoErro(new DOMException('Tempo esgotado', 'TimeoutError'))).toBe(MENSAGEM_SEM_RESPOSTA)
    expect(mensagemDoErro(new DOMException('Cancelada', 'AbortError'))).toBe(MENSAGEM_GENERICA)
  })
})

describe('codigoParaSuporte', () => {
  it('devolve o X-Request-Id quando há', () => {
    expect(codigoParaSuporte(erroDaApi(500))).toBe('req-123')
    expect(codigoParaSuporte(new TypeError('Failed to fetch'))).toBeNull()
  })
})

describe('deveRepetirConsulta', () => {
  it('repete falha de rede e 5xx até duas vezes', () => {
    expect(deveRepetirConsulta(0, erroDaApi(503))).toBe(true)
    expect(deveRepetirConsulta(1, new TypeError('Failed to fetch'))).toBe(true)
    expect(deveRepetirConsulta(2, erroDaApi(503))).toBe(false)
  })

  it('nunca repete um 4xx', () => {
    for (const status of [400, 401, 403, 404, 409, 429]) {
      expect(deveRepetirConsulta(0, erroDaApi(status))).toBe(false)
    }
  })

  it('não repete um erro de programação', () => {
    expect(deveRepetirConsulta(0, new Error('bug'))).toBe(false)
  })
})
