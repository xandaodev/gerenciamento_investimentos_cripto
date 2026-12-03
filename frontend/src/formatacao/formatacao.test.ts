import { describe, expect, it } from 'vitest'

import { Decimal } from './decimal'
import {
  formatarData,
  formatarDataCurta,
  formatarMoeda,
  formatarNumero,
  formatarPorcentagem,
  formatarPreco,
  formatarQuantidade,
} from './formatacao'

// espaço sem quebra entre o símbolo e o número, como o Intl do pt-BR
const _ = ' '

describe('Decimal', () => {
  it('usa 34 dígitos e HALF_UP, como o DECIMAL128 do backend', () => {
    expect(new Decimal(1).dividedBy(3).toString()).toBe('0.3333333333333333333333333333333333')
    // HALF_EVEN daria 0.12; HALF_UP dá 0.13
    expect(new Decimal('0.125').toDecimalPlaces(2).toString()).toBe('0.13')
    expect(new Decimal('2.5').toDecimalPlaces(0).toString()).toBe('3')
  })

  it('não perde casas que um number perderia', () => {
    const valor = new Decimal('68420.123456789012345678')
    expect(valor.times(2).toFixed()).toBe('136840.246913578024691356')
  })
})

describe('formatarMoeda', () => {
  it('formata em pt-BR com R$ e US$', () => {
    expect(formatarMoeda('45986.4', 'BRL')).toBe(`R$${_}45.986,40`)
    expect(formatarMoeda('68420', 'USD')).toBe(`US$${_}68.420,00`)
    expect(formatarMoeda('1234567890.5', 'BRL')).toBe(`R$${_}1.234.567.890,50`)
    expect(formatarMoeda('0', 'USD')).toBe(`US$${_}0,00`)
  })

  it('arredonda HALF_UP para 2 casas', () => {
    expect(formatarMoeda('10.005', 'BRL')).toBe(`R$${_}10,01`)
    expect(formatarMoeda('10.0049999', 'BRL')).toBe(`R$${_}10,00`)
    expect(formatarMoeda('-10.005', 'BRL')).toBe(`−R$${_}10,01`)
  })

  it('usa o sinal de menos tipográfico antes do símbolo', () => {
    expect(formatarMoeda('-1234.5', 'USD')).toBe(`−US$${_}1.234,50`)
  })

  it('mostra o + só quando pedido', () => {
    expect(formatarMoeda('312.4', 'USD')).toBe(`US$${_}312,40`)
    expect(formatarMoeda('312.4', 'USD', { sinal: true })).toBe(`+US$${_}312,40`)
    expect(formatarMoeda('-312.4', 'USD', { sinal: true })).toBe(`−US$${_}312,40`)
  })

  it('nunca mostra sinal num valor que arredonda para zero', () => {
    expect(formatarMoeda('-0.001', 'BRL', { sinal: true })).toBe(`R$${_}0,00`)
    expect(formatarMoeda('0.004', 'BRL', { sinal: true })).toBe(`R$${_}0,00`)
    expect(formatarMoeda('-0', 'BRL')).toBe(`R$${_}0,00`)
  })

  it('aceita Decimal', () => {
    expect(formatarMoeda(new Decimal('5.4').times('100'), 'BRL')).toBe(`R$${_}540,00`)
  })
})

describe('formatarPreco', () => {
  it('usa 4 casas abaixo de 50 e 2 a partir de 50', () => {
    expect(formatarPreco('16.42', 'USD')).toBe(`US$${_}16,4200`)
    expect(formatarPreco('49.99994', 'USD')).toBe(`US$${_}49,9999`)
    expect(formatarPreco('50', 'USD')).toBe(`US$${_}50,00`)
    expect(formatarPreco('68420', 'BRL')).toBe(`R$${_}68.420,00`)
    expect(formatarPreco('0.00001234', 'USD')).toBe(`US$${_}0,0000`)
  })

  it('decide pelo valor absoluto', () => {
    expect(formatarPreco('-16.42', 'USD', { sinal: true })).toBe(`−US$${_}16,4200`)
    expect(formatarPreco('-120', 'USD')).toBe(`−US$${_}120,00`)
  })
})

describe('formatarPorcentagem', () => {
  it('formata com 2 casas e vírgula', () => {
    expect(formatarPorcentagem('1.62')).toBe('1,62%')
    expect(formatarPorcentagem('12.5')).toBe('12,50%')
    expect(formatarPorcentagem('1234.5')).toBe('1.234,50%')
  })

  it('mostra + e − quando pedido', () => {
    expect(formatarPorcentagem('1.62', { sinal: true })).toBe('+1,62%')
    expect(formatarPorcentagem('-0.45', { sinal: true })).toBe('−0,45%')
    expect(formatarPorcentagem('0', { sinal: true })).toBe('0,00%')
    expect(formatarPorcentagem('-0.004', { sinal: true })).toBe('0,00%')
  })

  it('mostra o − mesmo sem pedir sinal', () => {
    expect(formatarPorcentagem('-3.1')).toBe('−3,10%')
  })
})

describe('formatarNumero', () => {
  it('formata sem símbolo, com as casas pedidas', () => {
    expect(formatarNumero('45986.4')).toBe('45.986,40')
    expect(formatarNumero('-1234.5678', 3)).toBe('−1.234,568')
    expect(formatarNumero('-0.001')).toBe('0,00')
  })
})

describe('formatarQuantidade', () => {
  it('não mostra zeros à direita', () => {
    expect(formatarQuantidade('0.04120000')).toBe('0,0412')
    expect(formatarQuantidade('820')).toBe('820')
    expect(formatarQuantidade('1234.5')).toBe('1.234,5')
  })

  it('arredonda para no máximo 8 casas, ou as pedidas', () => {
    expect(formatarQuantidade('0.123456789')).toBe('0,12345679')
    expect(formatarQuantidade('0.123456789', 6)).toBe('0,123457')
    expect(formatarQuantidade('0.000000001')).toBe('0')
  })

  it('mostra o − em quantidade negativa', () => {
    expect(formatarQuantidade('-0.5')).toBe('−0,5')
  })
})

describe('datas', () => {
  it('formata a data sem hora sem mudar o dia pelo fuso', () => {
    expect(formatarData('2026-12-02')).toBe('02/12/2026')
    expect(formatarDataCurta('2026-12-02')).toBe('02/12')
    expect(formatarDataCurta('2027-01-01')).toBe('01/01')
  })

  it('devolve o texto como veio se não for uma data', () => {
    expect(formatarData('ontem')).toBe('ontem')
    expect(formatarDataCurta('2026-12-02T10:00:00Z')).toBe('2026-12-02T10:00:00Z')
  })
})
