// O Zod gerado do contrato tem de carregar no navegador: um pattern que só o
// Java entende (como o \p{Cntrl} que a corretora já teve) quebra o módulo
// inteiro ao ser importado, e com ele todo formulário que o usa
import { describe, expect, it } from 'vitest'

import * as esquemas from './gerado/zod/criptovision.zod'

describe('contrato gerado', () => {
  it('todos os patterns viram RegExp válidas em JavaScript', () => {
    const padroes = Object.entries(esquemas).filter(([, valor]) => valor instanceof RegExp)
    expect(padroes.length).toBeGreaterThan(0)
  })

  it('a corretora recusa caracteres de controle, como o backend', () => {
    const { cadastrarTransacaoBodyCorretoraRegExp: corretora } = esquemas
    expect(corretora.test('Binance')).toBe(true)
    expect(corretora.test('Mercado Bitcoin — conta 2')).toBe(true)
    expect(corretora.test('Bin\nance')).toBe(false)
    expect(corretora.test('Bin\u0000ance')).toBe(false)
    expect(corretora.test('Bin\u007fance')).toBe(false)
  })
})
