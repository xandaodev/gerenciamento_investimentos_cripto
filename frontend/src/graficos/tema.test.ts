import { describe, expect, it } from 'vitest'

import { cores } from '../estilos/tokens'
import { comOpacidade, opcoesDoGrafico } from './tema'

describe('opcoesDoGrafico', () => {
  it('desliga o logo da TradingView, que injetaria um <style> bloqueado pela CSP', () => {
    expect(opcoesDoGrafico().layout?.attributionLogo).toBe(false)
  })

  it('não deixa uma tela religar o logo', () => {
    const opcoes = opcoesDoGrafico({ layout: { attributionLogo: true, fontSize: 13 } })
    expect(opcoes.layout?.attributionLogo).toBe(false)
    expect(opcoes.layout?.fontSize).toBe(13)
  })

  it('usa as cores do design', () => {
    const opcoes = opcoesDoGrafico()
    expect(opcoes.layout?.textColor).toBe(cores.textMuted)
    expect(opcoes.grid?.horzLines?.color).toBe(cores.chartGrid)
  })
})

describe('comOpacidade', () => {
  it('converte a cor do token para rgba, sem gradiente', () => {
    expect(comOpacidade(cores.accent, 0.08)).toBe('rgba(143, 211, 232, 0.08)')
  })

  it('recusa o que não é #rrggbb', () => {
    expect(() => comOpacidade('accent', 0.5)).toThrow('Cor inválida')
  })
})
