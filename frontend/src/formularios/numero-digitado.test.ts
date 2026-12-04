import { describe, expect, it } from 'vitest'

import { Decimal } from '../formatacao/decimal'
import { digitosDe, lerNumeroDigitado, paraAApi, paraOCampo, problemaDoNumero } from './numero-digitado'

describe('lerNumeroDigitado', () => {
  it.each([
    ['68420', '68420'],
    ['68420,5', '68420.5'],
    ['68420.5', '68420.5'],
    [' 0,0412 ', '0.0412'],
    [',5', '0.5'],
    ['10,', '10'],
    ['0.000000000000000001', '0.000000000000000001'],
  ])('lê "%s" como %s', (texto, esperado) => {
    expect(lerNumeroDigitado(texto)?.toFixed()).toBe(esperado)
  })

  it.each(['', '  ', 'abc', '-1', '1e5', '68.420,50', '1,000,000', '1 000', 'US$ 10', '+3'])(
    'recusa "%s"',
    (texto) => {
      expect(lerNumeroDigitado(texto)).toBeNull()
    },
  )

  it('nunca lê o ponto como separador de milhar', () => {
    expect(lerNumeroDigitado('68.420')?.toFixed()).toBe('68.42')
  })
})

describe('problemaDoNumero', () => {
  it('explica cada erro', () => {
    expect(problemaDoNumero('')).toBe('Preencha este campo.')
    expect(problemaDoNumero('68.420,50')).toBe('Use só um separador, o das casas decimais, sem separar os milhares.')
    expect(problemaDoNumero('-1')).toBe('Digite só números, com vírgula ou ponto nas casas decimais.')
    expect(problemaDoNumero('0,5')).toBeNull()
  })
})

describe('digitosDe', () => {
  it('conta os dígitos inteiros e as casas', () => {
    expect(digitosDe(new Decimal('68420.123'))).toEqual({ inteiros: 5, casas: 3 })
    expect(digitosDe(new Decimal('0.000000000000000001'))).toEqual({ inteiros: 0, casas: 18 })
    expect(digitosDe(new Decimal('100000000000000000000'))).toEqual({ inteiros: 21, casas: 0 })
  })
})

describe('paraOCampo e paraAApi', () => {
  it('escreve em notação simples, sem expoente', () => {
    const pequeno = new Decimal('0.0000001')
    expect(paraOCampo(pequeno)).toBe('0,0000001')
    expect(paraAApi(pequeno)).toBe('0.0000001')
    expect(paraOCampo(new Decimal('68420'))).toBe('68420')
  })
})
