import { describe, expect, it } from 'vitest'

import type { PosicaoDaCarteira } from '../../api/gerado/modelos'
import {
  caminhoDaLista,
  caminhoDoAtivo,
  comAtivo,
  descricaoDoGrafico,
  formatarPrecoDoEixo,
  INTERVALO_PADRAO,
  intervaloDaBusca,
  itensDaLista,
  rotuloDaOrigem,
  rotuloDoTipo,
  tickerDaRota,
  tickerPadrao,
} from './ativos'

function posicao(ticker: string, valorAtual: string | null): PosicaoDaCarteira {
  return { ticker, valorAtual, saldo: '1', custoTotal: '0' }
}

describe('intervaloDaBusca', () => {
  it('aceita só os intervalos da API e volta às velas diárias', () => {
    expect(intervaloDaBusca('4h').valor).toBe('4h')
    expect(intervaloDaBusca('1M').valor).toBe('1M')
    expect(intervaloDaBusca('1m').valor).toBe('1d')
    expect(intervaloDaBusca(null)).toBe(INTERVALO_PADRAO)
    expect(INTERVALO_PADRAO.valor).toBe('1d')
  })

  it('só as velas de horas e minutos mostram a hora', () => {
    expect(intervaloDaBusca('15m').comHora).toBe(true)
    expect(intervaloDaBusca('4h').comHora).toBe(true)
    expect(intervaloDaBusca('1d').comHora).toBe(false)
    expect(intervaloDaBusca('1w').comHora).toBe(false)
  })
})

describe('tickerDaRota', () => {
  it('em maiúsculas, sem espaços; vazio é nenhum', () => {
    expect(tickerDaRota('btc')).toBe('BTC')
    expect(tickerDaRota(' eth ')).toBe('ETH')
    expect(tickerDaRota(undefined)).toBeNull()
    expect(tickerDaRota('  ')).toBeNull()
  })
})

describe('itensDaLista e tickerPadrao', () => {
  it('abertos por valor (sem cotação no fim) e encerrados por ticker', () => {
    const itens = itensDaLista({
      ativos: [posicao('LINK', null), posicao('ETH', '10'), posicao('BTC', '20')],
      encerrados: [
        { ticker: 'SOL', pnlRealizado: '1' },
        { ticker: 'ADA', pnlRealizado: '-1' },
      ],
    })
    expect(itens.abertos.map((ativo) => ativo.ticker)).toEqual(['BTC', 'ETH', 'LINK'])
    expect(itens.encerrados.map((ativo) => ativo.ticker)).toEqual(['ADA', 'SOL'])
    expect(tickerPadrao(itens)).toBe('BTC')
  })

  it('sem posição aberta, o primeiro encerrado; com a carteira vazia, nenhum', () => {
    expect(tickerPadrao(itensDaLista({ ativos: [], encerrados: [{ ticker: 'SOL' }] }))).toBe('SOL')
    expect(tickerPadrao(itensDaLista({}))).toBeNull()
  })
})

describe('caminhos', () => {
  it('mantêm o intervalo, menos o padrão', () => {
    expect(caminhoDoAtivo('BTC', INTERVALO_PADRAO)).toBe('/ativos/BTC')
    expect(caminhoDoAtivo('BTC', intervaloDaBusca('4h'))).toBe('/ativos/BTC?intervalo=4h')
    expect(caminhoDaLista(INTERVALO_PADRAO)).toBe('/ativos')
    expect(caminhoDaLista(intervaloDaBusca('1w'))).toBe('/ativos?intervalo=1w')
  })

  it('levam o ativo à Nova transação e às Simulações', () => {
    expect(comAtivo('/transacoes/nova', 'BTC')).toBe('/transacoes/nova?ativo=BTC')
  })
})

describe('rótulos', () => {
  it('da origem e do tipo', () => {
    expect(rotuloDaOrigem('MANUAL')).toBe('Manual')
    expect(rotuloDaOrigem('IMPORTACAO_CSV')).toBe('Importação CSV')
    expect(rotuloDaOrigem('API')).toBe('API')
    expect(rotuloDaOrigem(undefined)).toBe('—')
    expect(rotuloDoTipo('COMPRA')).toBe('Compra')
    expect(rotuloDoTipo('VENDA')).toBe('Venda')
  })
})

describe('formatarPrecoDoEixo', () => {
  it('sem símbolo, com 4 casas abaixo de 50', () => {
    expect(formatarPrecoDoEixo(68420)).toBe('68.420,00')
    expect(formatarPrecoDoEixo(0.5123)).toBe('0,5123')
  })
})

describe('descricaoDoGrafico', () => {
  const velas = [
    { abertaEm: '2026-12-01T00:00:00Z', abertura: '10', maxima: '12', minima: '9', fechamento: '11' },
    { abertaEm: '2026-12-02T00:00:00Z', abertura: '11', maxima: '15', minima: '10', fechamento: '14' },
  ]

  it('o intervalo, os extremos e o preço médio, em dólar', () => {
    const texto = descricaoDoGrafico('BTC/USDT', intervaloDaBusca('1w'), velas, '9.5').replace(/\u00a0/g, ' ')
    expect(texto).toBe(
      'Velas semanais de BTC/USDT, as últimas 2, em dólar: mínima de US$ 9,0000, máxima de US$ 15,0000, ' +
        'último fechamento de US$ 14,0000. Seu preço médio: US$ 9,5000.',
    )
  })

  it('sem velas, diz que não há', () => {
    expect(descricaoDoGrafico('BTC/USDT', INTERVALO_PADRAO, [], null)).toBe('Velas diárias de BTC/USDT: sem velas.')
  })
})
