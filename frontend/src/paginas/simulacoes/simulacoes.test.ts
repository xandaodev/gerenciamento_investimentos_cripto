import { describe, expect, it } from 'vitest'

import type { PosicaoDaCarteira, ResumoDaCarteira } from '../../api/gerado/modelos'
import { Decimal } from '../../formatacao/decimal'
import { RESUMO_VAZIO } from '../../testes/renderizar'
import {
  ativoEscolhido,
  ativosSimulaveis,
  buscaDaSimulacao,
  camposIniciais,
  cotacaoDoAtivo,
  erroDoCampo,
  juntar,
  marcasDaFatia,
  marcasNaRegua,
  modoDaBusca,
  rotuloDoAtalho,
} from './simulacoes'

function posicao(ticker: string, saldo: string, valorAtual: string | null): PosicaoDaCarteira {
  return { ticker, saldo, custoTotal: '100', precoMedio: '1', valorAtual, precoAtual: valorAtual === null ? null : '1' }
}

function resumoCom(ativos: PosicaoDaCarteira[]): ResumoDaCarteira {
  return { ...RESUMO_VAZIO, ativos }
}

describe('modo e URL', () => {
  it('lê o modo da URL, e um valor desconhecido vale o preço-alvo', () => {
    expect(modoDaBusca('nova-compra')).toBe('nova-compra')
    expect(modoDaBusca('venda-parcial')).toBe('venda-parcial')
    expect(modoDaBusca(null)).toBe('preco-alvo')
    expect(modoDaBusca('qualquer')).toBe('preco-alvo')
  })

  it('grava o ativo e o modo na busca, sem o modo padrão', () => {
    const atual = new URLSearchParams('ativo=BTC&modo=nova-compra')
    expect(buscaDaSimulacao(atual, { ticker: 'ETH' }).toString()).toBe('ativo=ETH&modo=nova-compra')
    expect(buscaDaSimulacao(atual, { modo: 'preco-alvo' }).toString()).toBe('ativo=BTC')
    expect(buscaDaSimulacao(atual, { modo: 'venda-parcial' }).toString()).toBe('ativo=BTC&modo=venda-parcial')
    // a busca recebida não muda
    expect(atual.toString()).toBe('ativo=BTC&modo=nova-compra')
  })
})

describe('ativos para simular', () => {
  it('são as posições abertas na ordem da Visão geral, sem o USDT', () => {
    const resumo = resumoCom([
      posicao('LINK', '10', null),
      posicao('ETH', '1', '2500'),
      posicao('USDT', '500', '500'),
      posicao('BTC', '0.05', '3400'),
    ])
    expect(ativosSimulaveis(resumo).map((ativo) => ativo.ticker)).toEqual(['BTC', 'ETH', 'LINK'])
  })

  it('não há nada para simular sem posição aberta', () => {
    expect(ativosSimulaveis(RESUMO_VAZIO)).toEqual([])
    expect(ativosSimulaveis(resumoCom([posicao('USDT', '500', '500')]))).toEqual([])
    expect(ativosSimulaveis(resumoCom([posicao('BTC', '0', null)]))).toEqual([])
  })

  it('abre o ativo da URL ou a maior posição, e avisa do pedido sem posição', () => {
    const ativos = [posicao('BTC', '1', '3'), posicao('ETH', '1', '2')]
    expect(ativoEscolhido(ativos, null)).toEqual({ ativo: ativos[0], pedidoSemPosicao: null })
    expect(ativoEscolhido(ativos, ' eth ')).toEqual({ ativo: ativos[1], pedidoSemPosicao: null })
    expect(ativoEscolhido(ativos, 'SOL')).toEqual({ ativo: ativos[0], pedidoSemPosicao: 'SOL' })
    expect(ativoEscolhido([], 'BTC')).toBeNull()
  })

  it('a cotação é nula sem cotação, nunca zero', () => {
    expect(cotacaoDoAtivo(posicao('BTC', '1', null))).toBeNull()
    expect(cotacaoDoAtivo({ ticker: 'BTC', precoAtual: '0' })).toBeNull()
    expect(cotacaoDoAtivo({ ticker: 'BTC', precoAtual: '68420.5' })?.toFixed()).toBe('68420.5')
  })
})

describe('campos', () => {
  it('abrem com o alvo na cotação + 25%, o preço da compra na cotação, US$ 500 e 25%', () => {
    expect(camposIniciais(new Decimal('68420'))).toEqual({
      alvo: '85525',
      aporte: '500',
      precoDaCompra: '68420',
      fatia: 25,
    })
    expect(camposIniciais(new Decimal('16.42')).alvo).toBe('20,525')
  })

  it('sem cotação, o alvo e o preço da compra ficam para a pessoa digitar', () => {
    expect(camposIniciais(null)).toEqual({ alvo: '', aporte: '500', precoDaCompra: '', fatia: 25 })
  })

  it('um campo vazio não mostra erro, um valor mal digitado mostra', () => {
    expect(erroDoCampo('')).toBeUndefined()
    expect(erroDoCampo('  ')).toBeUndefined()
    expect(erroDoCampo('68420,5')).toBeUndefined()
    expect(erroDoCampo('0')).toBe('Digite um valor maior que zero.')
    expect(erroDoCampo('abc')).toBe('Digite só números, com vírgula ou ponto nas casas decimais.')
  })

  it('os atalhos têm o sinal tipográfico', () => {
    expect(rotuloDoAtalho(-20)).toBe('−20%')
    expect(rotuloDoAtalho(100)).toBe('+100%')
  })

  it('junta só as partes que existem', () => {
    expect(juntar(['+R$ 5,00', '+1,00%'])).toBe('+R$ 5,00 · +1,00%')
    expect(juntar([null, '+1,00%'])).toBe('+1,00%')
    expect(juntar([null, ''])).toBeUndefined()
    expect(juntar(['a', 'b'], ', ')).toBe('a, b')
  })
})

describe('régua', () => {
  it('põe as marcas nas posições proporcionais, com folga nas pontas', () => {
    const [medio, hoje, alvo] = marcasNaRegua([
      { rotulo: 'Preço médio', valor: new Decimal(100) },
      { rotulo: 'Hoje', valor: new Decimal(150) },
      { rotulo: 'Alvo', valor: new Decimal(200) },
    ])
    // de 90 (100 − 10%) a 210 (200 + 5%), em 4% a 96% da largura
    expect(medio?.posicao).toBeCloseTo(4 + (10 / 120) * 92)
    expect(hoje?.posicao).toBeCloseTo(4 + (60 / 120) * 92)
    expect(alvo?.posicao).toBeCloseTo(4 + (110 / 120) * 92)
    expect([medio, hoje, alvo].map((marca) => marca?.rotuloAcima)).toEqual([false, false, false])
  })

  it('sobe o rótulo de uma marca perto demais da anterior', () => {
    const marcas = marcasNaRegua([
      { rotulo: 'Preço médio', valor: new Decimal(100) },
      { rotulo: 'Hoje', valor: new Decimal(101) },
      { rotulo: 'Alvo', valor: new Decimal(200) },
    ])
    expect(marcas.map((marca) => marca.rotuloAcima)).toEqual([false, true, false])
  })

  it('com todos os valores iguais, as marcas ficam no meio', () => {
    const marcas = marcasNaRegua([
      { rotulo: 'Hoje', valor: new Decimal(0) },
      { rotulo: 'Alvo', valor: new Decimal(0) },
    ])
    expect(marcas.map((marca) => marca.posicao)).toEqual([50, 50])
  })

  it('a régua da venda vai de 0% a 100%, com o rótulo da venda acima nas pontas', () => {
    const [zero, venda, cem] = marcasDaFatia(50)
    expect([zero?.posicao, venda?.posicao, cem?.posicao]).toEqual([4, 50, 96])
    expect(venda?.rotulo).toBe('Venda de 50%')
    expect(venda?.rotuloAcima).toBe(false)
    expect(marcasDaFatia(5)[1]?.rotuloAcima).toBe(true)
    expect(marcasDaFatia(100)[1]?.rotuloAcima).toBe(true)
  })
})
