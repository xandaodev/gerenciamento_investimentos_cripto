import { TickMarkType, type UTCTimestamp } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'

import { emOrdemCrescente, marcaDoEixo, rotuloDoPonto, tempoEmUtc, tempoNoFusoLocal } from './eixo-do-tempo'

const segundos = (instante: string) => (Date.parse(instante) / 1000) as UTCTimestamp

// os testes rodam no fuso de São Paulo (UTC−3)
describe('tempoNoFusoLocal', () => {
  it('escreve a hora de Brasília como se fosse UTC', () => {
    // 03/12 00h UTC é 02/12 21h em Brasília
    expect(tempoNoFusoLocal('2026-12-03T00:00:00Z')).toBe(segundos('2026-12-02T21:00:00Z'))
  })

  it('assim, a marca de mês fica no 1º do mês local', () => {
    const tempo = tempoNoFusoLocal('2026-12-01T03:00:00Z')
    expect(marcaDoEixo(tempo, TickMarkType.Month)).toBe('dez.')
    expect(marcaDoEixo(tempo, TickMarkType.DayOfMonth)).toBe('01/12')
    expect(marcaDoEixo(tempo, TickMarkType.Time)).toBe('00:00')
    expect(marcaDoEixo(tempo, TickMarkType.Year)).toBe('2026')
  })
})

describe('tempoEmUtc', () => {
  it('não desloca: a vela diária fica no dia UTC dela', () => {
    expect(tempoEmUtc('2026-12-02T00:00:00Z')).toBe(segundos('2026-12-02T00:00:00Z'))
  })
})

describe('rotuloDoPonto', () => {
  const tempo = tempoNoFusoLocal('2026-12-02T17:45:00Z')

  it('mostra a hora só nas séries por hora', () => {
    expect(rotuloDoPonto(tempo, true)).toBe('02/12/2026 14:45')
    expect(rotuloDoPonto(tempo, false)).toBe('02/12/2026')
  })

  it('ignora um tempo que não é um instante', () => {
    expect(rotuloDoPonto('2026-12-02', true)).toBe('')
    expect(marcaDoEixo({ year: 2026, month: 12, day: 2 }, TickMarkType.DayOfMonth)).toBe('')
  })
})

describe('emOrdemCrescente', () => {
  it('ordena e, com dois pontos no mesmo horário, fica o mais recente', () => {
    const pontos = [
      { time: 30 as UTCTimestamp, value: 3 },
      { time: 10 as UTCTimestamp, value: 1 },
      { time: 20 as UTCTimestamp, value: 2 },
      // na volta do horário de verão, a mesma hora local aparece duas vezes
      { time: 20 as UTCTimestamp, value: 2.5 },
    ]
    expect(emOrdemCrescente(pontos)).toEqual([
      { time: 10, value: 1 },
      { time: 20, value: 2.5 },
      { time: 30, value: 3 },
    ])
  })
})
