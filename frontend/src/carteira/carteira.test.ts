import { describe, expect, it } from 'vitest'

import type { PosicaoDaCarteira } from '../api/gerado/modelos'
import {
  alocacaoPercentual,
  carteiraVazia,
  custoDasPosicoes,
  extremos,
  maioresPosicoes,
  ordenarPorValor,
  serieDoPatrimonio,
  velasDoGrafico,
} from './carteira'

function posicao(ticker: string, valorAtual: string | null, extras: Partial<PosicaoDaCarteira> = {}): PosicaoDaCarteira {
  return { ticker, valorAtual, saldo: '1', custoTotal: '0', ...extras }
}

describe('carteiraVazia', () => {
  it('só sem posições e sem ativos encerrados', () => {
    expect(carteiraVazia({ ativos: [], encerrados: [] })).toBe(true)
    expect(carteiraVazia({})).toBe(true)
    expect(carteiraVazia({ ativos: [], encerrados: [{ ticker: 'BTC', pnlRealizado: '10' }] })).toBe(false)
    expect(carteiraVazia({ ativos: [posicao('BTC', '1')] })).toBe(false)
  })
})

describe('custoDasPosicoes', () => {
  it('soma o custo exato, sem perder casas', () => {
    const ativos = [
      posicao('BTC', '1', { custoTotal: '2531.123456789012345678' }),
      posicao('ETH', '1', { custoTotal: '0.000000000000000001' }),
    ]
    expect(custoDasPosicoes(ativos).toFixed()).toBe('2531.123456789012345679')
    expect(custoDasPosicoes([]).toFixed()).toBe('0')
  })
})

describe('ordenarPorValor', () => {
  it('do maior para o menor, com os sem cotação no fim, por ticker', () => {
    const ordenados = ordenarPorValor([
      posicao('SOL', null),
      posicao('ETH', '2537.25'),
      posicao('ADA', null),
      posicao('BTC', '2818.9'),
      posicao('LINK', '2537.25'),
    ])
    expect(ordenados.map((ativo) => ativo.ticker)).toEqual(['BTC', 'ETH', 'LINK', 'ADA', 'SOL'])
  })

  it('compara como decimal, não como texto', () => {
    const ordenados = ordenarPorValor([posicao('A', '9.5'), posicao('B', '10')])
    expect(ordenados.map((ativo) => ativo.ticker)).toEqual(['B', 'A'])
  })
})

describe('alocacaoPercentual', () => {
  it('é a fatia do patrimônio', () => {
    expect(alocacaoPercentual(posicao('BTC', '25'), '200')?.toFixed()).toBe('12.5')
  })

  it('é nula sem cotação ou com o patrimônio zerado', () => {
    expect(alocacaoPercentual(posicao('BTC', null), '200')).toBeNull()
    expect(alocacaoPercentual(posicao('BTC', '0'), '0')).toBeNull()
    expect(alocacaoPercentual(posicao('BTC', '1'), undefined)).toBeNull()
  })
})

describe('maioresPosicoes', () => {
  it('as duas maiores com cotação, sem o USDT, que não tem velas', () => {
    const maiores = maioresPosicoes([
      posicao('USDT', '9000'),
      posicao('SOL', null),
      posicao('LINK', '100'),
      posicao('BTC', '5000'),
      posicao('ETH', '3000'),
    ])
    expect(maiores.map((ativo) => ativo.ticker)).toEqual(['BTC', 'ETH'])
  })

  it('devolve menos quando não há duas', () => {
    expect(maioresPosicoes([posicao('USDT', '10'), posicao('BTC', '1')]).map((a) => a.ticker)).toEqual(['BTC'])
    expect(maioresPosicoes([posicao('USDT', '10')])).toEqual([])
  })
})

describe('serieDoPatrimonio', () => {
  it('põe os pontos no fuso local, em ordem, e pula os incompletos', () => {
    const serie = serieDoPatrimonio([
      { instante: '2026-12-03T00:00:00Z', valor: '120.5', custo: '100', estimado: false },
      { instante: '2026-12-02T00:00:00Z', valor: '110', custo: '100', estimado: false },
      { instante: '2026-12-04T00:00:00Z' },
    ])
    // fuso de São Paulo: 3 horas antes
    expect(serie).toEqual([
      { time: Date.parse('2026-12-01T21:00:00Z') / 1000, value: 110 },
      { time: Date.parse('2026-12-02T21:00:00Z') / 1000, value: 120.5 },
    ])
  })
})

describe('velasDoGrafico', () => {
  it('mantém o dia UTC da vela e pula as incompletas', () => {
    const velas = velasDoGrafico([
      { abertaEm: '2026-12-02T00:00:00Z', abertura: '1', maxima: '3', minima: '0.5', fechamento: '2', volume: '9' },
      { abertaEm: '2026-12-03T00:00:00Z', abertura: '2' },
    ])
    expect(velas).toEqual([{ time: Date.parse('2026-12-02T00:00:00Z') / 1000, open: 1, high: 3, low: 0.5, close: 2 }])
  })

  it('as de horas e minutos ficam no fuso de quem vê (os testes rodam no de São Paulo)', () => {
    const [vela] = velasDoGrafico(
      [{ abertaEm: '2026-12-02T15:00:00Z', abertura: '1', maxima: '3', minima: '0.5', fechamento: '2' }],
      true,
    )
    // 12h em São Paulo, escrito como se fosse UTC
    expect(vela?.time).toBe(Date.parse('2026-12-02T12:00:00Z') / 1000)
  })
})

describe('extremos', () => {
  it('primeiro, último, mínimo e máximo, como decimal', () => {
    const resultado = extremos(['10', '9.5', '100', '42'])
    expect(resultado?.primeiro.toFixed()).toBe('10')
    expect(resultado?.ultimo.toFixed()).toBe('42')
    expect(resultado?.minimo.toFixed()).toBe('9.5')
    expect(resultado?.maximo.toFixed()).toBe('100')
    expect(extremos([])).toBeNull()
  })
})
