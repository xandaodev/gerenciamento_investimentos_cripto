import { describe, expect, it } from 'vitest'

import { posicaoDe, SEM_POSICAO } from '../../calculos/posicao'
import { Decimal } from '../../formatacao/decimal'
import {
  avisoDoPreco,
  calcularPrevia,
  camposDaTransacao,
  saldoDisponivel,
  equivalenteNoOutroModo,
  comFuso,
  instanteDoCampo,
  paraOCampoDeData,
  quantidadeDoTotal,
  validarTransacao,
  type CamposDaTransacao,
  type ContextoDaValidacao,
} from './nova-transacao'

// Os testes rodam no fuso de São Paulo (vite.config.ts)
const AGORA = new Date('2026-12-04T15:30:00Z')
const DATA_INICIAL = '2026-12-04T12:30'

const CAMPOS: CamposDaTransacao = {
  tipo: 'COMPRA',
  ticker: 'btc',
  informarPor: 'quantidade',
  quantidade: '0,0073',
  valorTotal: '',
  precoUnitario: '68420',
  taxa: '0,68',
  data: DATA_INICIAL,
  corretora: '  Binance ',
}

const CONTEXTO: ContextoDaValidacao = { agora: AGORA, dataInicial: DATA_INICIAL, saldo: new Decimal('0.0412') }

function erros(campos: Partial<CamposDaTransacao>, contexto: Partial<ContextoDaValidacao> = {}) {
  const resultado = validarTransacao({ ...CAMPOS, ...campos }, { ...CONTEXTO, ...contexto })
  return resultado.valida ? {} : resultado.erros
}

describe('data e hora', () => {
  it('manda a hora do campo com o deslocamento do fuso', () => {
    const instante = instanteDoCampo('2026-11-27T10:42')
    expect(instante?.toISOString()).toBe('2026-11-27T13:42:00.000Z')
    expect(comFuso(instante ?? new Date())).toBe('2026-11-27T10:42:00-03:00')
  })

  it('usa o deslocamento daquela data, mesmo no antigo horário de verão', () => {
    expect(comFuso(instanteDoCampo('2018-01-10T09:00') ?? new Date())).toBe('2018-01-10T09:00:00-02:00')
  })

  it('leva uma hora que não existiu (início do horário de verão) para a seguinte', () => {
    expect(comFuso(instanteDoCampo('2017-10-15T00:30') ?? new Date())).toBe('2017-10-15T01:30:00-02:00')
  })

  it('recusa um valor incompleto e devolve o campo no formato do datetime-local', () => {
    expect(instanteDoCampo('2026-11-27')).toBeNull()
    expect(paraOCampoDeData(AGORA)).toBe('2026-12-04T12:30')
  })
})

describe('quantidadeDoTotal', () => {
  it('corta nas 18 casas, para baixo', () => {
    expect(quantidadeDoTotal(new Decimal('500'), new Decimal('68420')).toFixed()).toBe('0.007307804735457468')
    // 2/3 = 0,666…: arredondar para cima passaria do valor digitado
    expect(quantidadeDoTotal(new Decimal('2'), new Decimal('3')).toFixed()).toBe('0.666666666666666666')
    expect(quantidadeDoTotal(new Decimal('100'), new Decimal('4')).toFixed()).toBe('25')
  })
})

describe('equivalenteNoOutroModo', () => {
  // os três casos da revisão independente do PR #54: arredondar o total a 2
  // casas mudava a quantidade gravada (e, no segundo, passava do saldo)
  it.each([
    ['0,0073', '68420', '499,466'],
    ['0,0412', '68420,37', '2818,919244'],
    ['1,23456789', '0,08765', '0,1082098755585'],
  ])('troca %s a %s pelo total exato %s e volta à mesma quantidade', (quantidade, preco, total) => {
    const porQuantidade = { ...CAMPOS, quantidade, precoUnitario: preco }
    expect(equivalenteNoOutroModo(porQuantidade)).toEqual({ valorTotal: total })
    const porTotal = { ...porQuantidade, informarPor: 'total' as const, quantidade: '', valorTotal: total }
    expect(equivalenteNoOutroModo(porTotal)).toEqual({ quantidade })
    const resultado = validarTransacao({ ...porTotal, taxa: '' }, CONTEXTO)
    expect(resultado.valida && resultado.dados.quantidade).toBe(quantidade.replace(',', '.'))
  })

  it('aceita o total exato com mais de 18 casas', () => {
    const resultado = validarTransacao(
      {
        ...CAMPOS,
        informarPor: 'total',
        valorTotal: '0,000000000000000001000000000000000001',
        precoUnitario: '0,000000000000000001',
      },
      CONTEXTO,
    )
    // (10⁻¹⁸ + 10⁻³⁶) ÷ 10⁻¹⁸ = 1 + 10⁻¹⁸, sem perder a última casa
    expect(resultado.valida && resultado.dados.quantidade).toBe('1.000000000000000001')
  })

  it('espera a quantidade e o preço serem números', () => {
    expect(equivalenteNoOutroModo({ ...CAMPOS, quantidade: '' })).toBeNull()
    expect(equivalenteNoOutroModo({ ...CAMPOS, precoUnitario: '' })).toBeNull()
  })
})

describe('avisoDoPreco', () => {
  it('avisa quando o preço fica a mais de 50% da cotação', () => {
    const aviso =
      'Bem longe da cotação de hoje (US$ 68.420,00). Numa data antiga, tudo bem; senão, confira o separador: ' +
      'vírgula e ponto valem como casas decimais.'
    // o símbolo e o número vêm separados por espaço sem quebra
    const comEspacoComum = (texto: string | null) => texto?.replace(/\u00A0/g, ' ')
    expect(comEspacoComum(avisoDoPreco('68.420', '68420'))).toBe(aviso)
    expect(comEspacoComum(avisoDoPreco('102631', '68420'))).toBe(aviso)
    expect(avisoDoPreco('34210', '68420')).toBeNull()
    expect(avisoDoPreco('102630', '68420')).toBeNull()
  })

  it('não avisa sem cotação nem com o preço inválido', () => {
    expect(avisoDoPreco('68,42', undefined)).toBeNull()
    expect(avisoDoPreco('abc', '68420')).toBeNull()
  })
})

describe('validarTransacao', () => {
  it('monta o corpo da API com os valores em texto e sem a data, se ela não mudou', () => {
    expect(validarTransacao(CAMPOS, CONTEXTO)).toEqual({
      valida: true,
      dados: {
        tipo: 'COMPRA',
        ticker: 'BTC',
        quantidade: '0.0073',
        precoUnitario: '68420',
        taxa: '0.68',
        data: null,
        corretora: 'Binance',
      },
    })
  })

  it('manda a data com o fuso quando a pessoa a muda', () => {
    const resultado = validarTransacao({ ...CAMPOS, data: '2025-03-10T14:00' }, CONTEXTO)
    expect(resultado.valida && resultado.dados.data).toBe('2025-03-10T14:00:00-03:00')
  })

  it('tira a quantidade do valor total e manda taxa zero e corretora nula quando vazias', () => {
    const resultado = validarTransacao(
      { ...CAMPOS, informarPor: 'total', quantidade: 'lixo', valorTotal: '500', taxa: '', corretora: ' ' },
      CONTEXTO,
    )
    expect(resultado.valida && resultado.dados).toMatchObject({
      quantidade: '0.007307804735457468',
      taxa: '0',
      corretora: null,
    })
  })

  it('aponta o erro de cada campo', () => {
    expect(erros({ ticker: ' ' })).toEqual({ ticker: 'Escolha o ativo.' })
    expect(erros({ ticker: 'BTC-USD' })).toEqual({ ticker: 'Use só letras e números, como BTC.' })
    expect(erros({ quantidade: '' })).toEqual({ quantidade: 'Preencha este campo.' })
    expect(erros({ quantidade: '0' })).toEqual({ quantidade: 'Digite um valor maior que zero.' })
    expect(erros({ quantidade: '0,0000000000000000001' })).toEqual({
      quantidade: 'Use no máximo 18 casas decimais.',
    })
    expect(erros({ precoUnitario: '68.420,00' })).toEqual({
      precoUnitario: 'Use só um separador, o das casas decimais, sem separar os milhares.',
    })
    expect(erros({ precoUnitario: '123456789012345678901' })).toEqual({
      precoUnitario: 'Use no máximo 20 dígitos antes da vírgula.',
    })
    expect(erros({ taxa: '-1' })).toEqual({ taxa: 'Digite só números, com vírgula ou ponto nas casas decimais.' })
    expect(erros({ corretora: 'x'.repeat(61) })).toEqual({ corretora: 'Use no máximo 60 caracteres.' })
    expect(erros({ corretora: 'Bin\u0007ance' })).toEqual({
      corretora: 'A corretora não pode ter caracteres de controle.',
    })
  })

  it('aceita taxa zero e recusa só o campo de quantidade que está à vista', () => {
    expect(erros({ taxa: '0' })).toEqual({})
    expect(erros({ informarPor: 'total', valorTotal: '' })).toEqual({ valorTotal: 'Preencha este campo.' })
  })

  it('recusa um total que daria quantidade zero', () => {
    expect(erros({ informarPor: 'total', valorTotal: '0,000000000000000001', precoUnitario: '68420' })).toEqual({
      valorTotal: 'O valor é pequeno demais para este preço: a quantidade ficaria zero.',
    })
  })

  it('confere a data só quando ela mudou', () => {
    expect(erros({ data: '2026-12-04T12:32' })).toEqual({ data: 'A data não pode estar no futuro.' })
    expect(erros({ data: '2026-12-04T12:31' })).toEqual({})
    expect(erros({ data: '2009-01-02T21:59' })).toEqual({
      data: 'A data não pode ser anterior a 03/01/2009, quando o Bitcoin foi criado.',
    })
    // em janeiro de 2009, São Paulo estava no horário de verão (−02:00): 22h
    // de 02/01 já é 03/01 em UTC
    expect(erros({ data: '2009-01-02T22:00' })).toEqual({})
    expect(erros({ data: '' })).toEqual({ data: 'Escolha a data e a hora.' })
  })

  it('recusa vender mais do que o saldo de hoje', () => {
    expect(erros({ tipo: 'VENDA', quantidade: '0,05', taxa: '' })).toEqual({ quantidade: 'Você tem só 0,0412 BTC.' })
    expect(erros({ tipo: 'VENDA', quantidade: '0,05', taxa: '' }, { saldo: new Decimal(0) })).toEqual({
      quantidade: 'Você não tem BTC para vender.',
    })
    expect(erros({ tipo: 'VENDA', informarPor: 'total', valorTotal: '5000', taxa: '' })).toEqual({
      valorTotal: 'Você tem só 0,0412 BTC.',
    })
    // sem saber o saldo, quem confere é o backend
    expect(erros({ tipo: 'VENDA', quantidade: '0,05', taxa: '' }, { saldo: null })).toEqual({})
  })

  it('recusa taxa de venda acima do valor da venda', () => {
    expect(erros({ tipo: 'VENDA', quantidade: '0,0001', precoUnitario: '100', taxa: '0,02' })).toEqual({
      taxa: 'A taxa da venda não pode ser maior que o valor da venda (quantidade × preço).',
    })
    expect(erros({ tipo: 'VENDA', quantidade: '0,0001', precoUnitario: '100', taxa: '0,01' })).toEqual({})
  })
})

describe('calcularPrevia', () => {
  const atual = { posicao: posicaoDe('0.0412', '2523.5'), ultimaTransacaoEm: '2026-11-20T13:00:00Z' }
  const contexto = { atual, dataInicial: DATA_INICIAL }

  it('mostra o novo preço médio na compra', () => {
    const previa = calcularPrevia(CAMPOS, contexto)
    expect(previa?.total.toFixed()).toBe('499.466')
    expect(previa?.quantidade.toFixed()).toBe('0.0073')
    expect(previa?.efeito).toMatchObject({ tipo: 'compra' })
    if (previa?.efeito.tipo !== 'compra') return
    expect(previa.efeito.precoMedioNovo.toFixed()).toBe('62343.216494845360824742')
    expect(previa.efeito.precoMedioAnterior?.toFixed()).toBe('61250')
  })

  it('mostra o preço médio da primeira compra, sem o anterior', () => {
    const previa = calcularPrevia(CAMPOS, { ...contexto, atual: { posicao: SEM_POSICAO, ultimaTransacaoEm: null } })
    if (previa?.efeito.tipo !== 'compra') throw new Error('esperava a prévia de compra')
    expect(previa.efeito.precoMedioAnterior).toBeNull()
    expect(previa.efeito.precoMedioNovo.toFixed()).toBe('68513.150684931506849315')
  })

  it('mostra o lucro realizado e o que sobra na venda', () => {
    const previa = calcularPrevia({ ...CAMPOS, tipo: 'VENDA', quantidade: '0,0412', taxa: '1,5' }, contexto)
    if (previa?.efeito.tipo !== 'venda') throw new Error('esperava a prévia de venda')
    expect(previa.efeito.lucroRealizado.toFixed()).toBe('293.904')
    expect(previa.efeito.valorRecebido.toFixed()).toBe('2817.404')
    expect(previa.efeito.saldoQueFica.toFixed()).toBe('0')
  })

  it('não inventa efeito quando a venda passa do saldo ou a posição não chegou', () => {
    expect(calcularPrevia({ ...CAMPOS, tipo: 'VENDA', quantidade: '1' }, contexto)?.efeito).toEqual({
      tipo: 'sem-saldo',
    })
    expect(calcularPrevia(CAMPOS, { ...contexto, atual: null })?.efeito).toEqual({ tipo: 'sem-posicao' })
  })

  it('não calcula o efeito de uma data anterior à última transação do ativo', () => {
    expect(calcularPrevia({ ...CAMPOS, data: '2026-11-20T09:59' }, contexto)?.efeito).toEqual({
      tipo: 'data-anterior',
      ultimaTransacaoEm: '2026-11-20T13:00:00Z',
    })
    expect(calcularPrevia({ ...CAMPOS, data: '2026-11-20T10:00' }, contexto)?.efeito.tipo).toBe('compra')
  })

  it('espera a quantidade e o preço serem números', () => {
    expect(calcularPrevia({ ...CAMPOS, quantidade: '' }, contexto)).toBeNull()
    expect(calcularPrevia({ ...CAMPOS, precoUnitario: 'abc' }, contexto)).toBeNull()
  })
})

describe('edição (2.9b)', () => {
  const VENDA = {
    id: 12,
    tipo: 'VENDA',
    ticker: 'BTC',
    quantidade: '0.014615609470914937',
    precoUnitario: '68420.37',
    taxa: '0.5',
    data: '2026-11-20T13:00:42.123456Z',
    corretora: 'Binance',
  } as const

  it('abre com os valores exatos e a data no fuso do navegador', () => {
    expect(camposDaTransacao(VENDA)).toEqual({
      tipo: 'VENDA',
      ticker: 'BTC',
      informarPor: 'quantidade',
      quantidade: '0,014615609470914937',
      valorTotal: '',
      precoUnitario: '68420,37',
      taxa: '0,5',
      data: '2026-11-20T10:00',
      corretora: 'Binance',
    })
    expect(camposDaTransacao({ ...VENDA, tipo: 'COMPRA', taxa: '0', corretora: null })).toMatchObject({
      tipo: 'COMPRA',
      taxa: '',
      corretora: '',
    })
  })

  it('sem mudar a data, não a envia: a transação mantém a que tinha', () => {
    const campos = camposDaTransacao(VENDA)
    const resultado = validarTransacao(campos, { agora: AGORA, dataInicial: campos.data, saldo: new Decimal(1) })
    expect(resultado).toEqual({
      valida: true,
      dados: {
        tipo: 'VENDA',
        ticker: 'BTC',
        quantidade: '0.014615609470914937',
        precoUnitario: '68420.37',
        taxa: '0.5',
        data: null,
        corretora: 'Binance',
      },
    })
  })

  it('o saldo para vender não conta a transação editada', () => {
    const transacoes = [VENDA, { id: 3, tipo: 'COMPRA', quantidade: '1' }] as const
    // uma venda volta ao saldo
    expect(saldoDisponivel(new Decimal('0.5'), transacoes, 12)).toEqual({
      saldo: new Decimal('0.514615609470914937'),
      semAEditada: true,
    })
    // uma compra sai dele, e o saldo pode ficar negativo
    expect(saldoDisponivel(new Decimal('0.5'), transacoes, 3)).toEqual({ saldo: new Decimal('-0.5'), semAEditada: true })
    // a transação é de outro ativo, ou é uma nova
    expect(saldoDisponivel(new Decimal('0.5'), transacoes, 99)).toEqual({ saldo: new Decimal('0.5'), semAEditada: false })
    expect(saldoDisponivel(new Decimal('0.5'), undefined, null)).toEqual({ saldo: new Decimal('0.5'), semAEditada: false })
  })

  it('com o saldo sem a editada negativo ou zero, não há o que vender', () => {
    expect(erros({ tipo: 'VENDA' }, { saldo: new Decimal('-0.5') })).toEqual({
      quantidade: 'Você não tem BTC para vender.',
    })
  })

  it('a prévia da edição mostra só o total, a quantidade e a taxa', () => {
    const campos = camposDaTransacao(VENDA)
    const previa = calcularPrevia(campos, {
      atual: { posicao: posicaoDe('1', '60000'), ultimaTransacaoEm: null },
      dataInicial: campos.data,
      edicao: true,
    })
    expect(previa?.efeito).toEqual({ tipo: 'edicao' })
    expect(previa?.quantidade.toFixed()).toBe('0.014615609470914937')
    expect(previa?.taxa.toFixed()).toBe('0.5')
  })
})
