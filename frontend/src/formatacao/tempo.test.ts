import { describe, expect, it } from 'vitest'

import {
  formatarAno,
  formatarDataEHora,
  formatarDiaDoInstante,
  formatarDiaEMes,
  formatarHorario,
  formatarMes,
} from './tempo'

// os testes rodam no fuso de São Paulo (vite.config.ts, test.env.TZ)
describe('instantes', () => {
  const instante = '2026-12-03T00:30:00Z'

  it('mostra no fuso de quem usa o app', () => {
    // 00h30 UTC de 03/12 é 21h30 de 02/12 em Brasília
    expect(formatarHorario(instante)).toBe('21:30')
    expect(formatarDiaDoInstante(instante)).toBe('02/12/2026')
    expect(formatarDataEHora(instante)).toBe('02/12/2026 21:30')
    expect(formatarDiaEMes(instante)).toBe('02/12')
  })

  it('aceita um fuso fixo e milissegundos', () => {
    expect(formatarDiaDoInstante(instante, 'UTC')).toBe('03/12/2026')
    expect(formatarHorario(Date.parse(instante), 'UTC')).toBe('00:30')
    expect(formatarMes('2026-12-01T00:00:00Z', 'UTC')).toBe('dez.')
    expect(formatarAno('2027-01-01T00:00:00Z', 'UTC')).toBe('2027')
  })
})
