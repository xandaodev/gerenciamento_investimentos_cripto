import { describe, expect, it } from 'vitest'

import { Decimal } from '../formatacao/decimal'
import { aplicarCompra, aplicarVenda, posicaoDe, precoMedio, SEM_POSICAO, valorBruto } from './posicao'

// Os valores esperados saíram do BigDecimal do Java, com as contas do
// CarteiraService.processarTransacao (exatas, a divisão do custo com 34 dígitos
// HALF_UP e o preço médio com 18 casas HALF_UP). Comparados pelo valor, porque
// o Java guarda zeros à direita ("3023.6460")
function igual(valor: Decimal | null, esperado: string) {
  expect(valor?.equals(esperado), `${valor?.toFixed() ?? 'nulo'} deveria ser ${esperado}`).toBe(true)
}

describe('aplicarCompra', () => {
  it('soma a quantidade ao saldo e quantidade × preço + taxa ao custo', () => {
    const depois = aplicarCompra(posicaoDe('0.0412', '2523.5'), {
      quantidade: '0.0073',
      precoUnitario: '68420',
      taxa: '0.68',
    })
    igual(depois.saldo, '0.0485')
    igual(depois.custoTotal, '3023.646')
    igual(precoMedio(depois), '62343.216494845360824742')
  })

  it('parte do zero na primeira compra', () => {
    const depois = aplicarCompra(SEM_POSICAO, {
      quantidade: '0.000000000000000001',
      precoUnitario: '68420.123456789012345678',
      taxa: '0',
    })
    igual(depois.custoTotal, '0.000000000000068420123456789012345678')
    igual(precoMedio(depois), '68420.123456789012345678')
  })

  it('não arredonda o custo, mesmo passando de 34 dígitos', () => {
    const depois = aplicarCompra(
      posicaoDe('12345678901234567890.123456789012345678', '98765432109876543210.987654321098765432'),
      {
        quantidade: '0.123456789012345678',
        precoUnitario: '99999999999999999999.999999999999999999',
        taxa: '0.000000000000000001',
      },
    )
    igual(depois.saldo, '12345678901234567890.246913578024691356')
    igual(depois.custoTotal, '111111111011111111010.987654321098765432876543210987654322')
    igual(precoMedio(depois), '9.000000072900000656')
  })
})

describe('aplicarVenda', () => {
  it('mantém o preço médio e tira o lucro do valor líquido', () => {
    const resultado = aplicarVenda(posicaoDe('3', '100'), { quantidade: '1', precoUnitario: '50', taxa: '0.1' })
    expect(resultado).not.toBeNull()
    igual(resultado?.posicao.saldo ?? null, '2')
    igual(resultado?.posicao.custoTotal ?? null, '66.66666666666666666666666666666667')
    igual(resultado?.lucroRealizado ?? null, '16.56666666666666666666666666666667')
    igual(resultado?.valorRecebido ?? null, '49.9')
    igual(precoMedio(resultado?.posicao ?? SEM_POSICAO), '33.333333333333333333')
  })

  it('zera o custo na venda de tudo', () => {
    const resultado = aplicarVenda(posicaoDe('0.0412', '2523.5'), {
      quantidade: '0.0412',
      precoUnitario: '68420',
      taxa: '1.5',
    })
    igual(resultado?.posicao.custoTotal ?? null, '0')
    igual(resultado?.lucroRealizado ?? null, '293.904')
    expect(precoMedio(resultado?.posicao ?? SEM_POSICAO)).toBeNull()
  })

  it('multiplica sem arredondar antes da divisão de 34 dígitos', () => {
    const resultado = aplicarVenda(
      posicaoDe('12345678901234567890.123456789012345678', '98765432109876543210.987654321098765432'),
      { quantidade: '0.123456789012345678', precoUnitario: '70000.5', taxa: '0.25' },
    )
    igual(resultado?.posicao.custoTotal ?? null, '98765432109876543210')
    igual(resultado?.lucroRealizado ?? null, '8640.799304937604867407')
    igual(precoMedio(resultado?.posicao ?? SEM_POSICAO), '8.000000072900000663')
  })

  it('recusa vender mais do que o saldo', () => {
    expect(aplicarVenda(posicaoDe('0.5', '100'), { quantidade: '0.500000000000000001', precoUnitario: '1', taxa: '0' })).toBeNull()
    expect(aplicarVenda(SEM_POSICAO, { quantidade: '1', precoUnitario: '1', taxa: '0' })).toBeNull()
  })
})

describe('precoMedio e valorBruto', () => {
  it('não inventa preço médio sem saldo', () => {
    expect(precoMedio(SEM_POSICAO)).toBeNull()
  })

  it('multiplica a quantidade pelo preço sem arredondar', () => {
    igual(
      valorBruto({ quantidade: '0.123456789012345678', precoUnitario: '99999999999999999999.999999999999999999' }),
      '12345678901234567799.999999999999999999876543210987654322',
    )
  })

  it('não muda o valor ao trocar a precisão do Decimal', () => {
    // o construtor do decimal.js não arredonda: o custo exato sobrevive à volta
    // para o Decimal de 34 dígitos
    const longo = '111111111011111111010.987654321098765432876543210987654322'
    expect(new Decimal(longo).toFixed()).toBe(longo)
  })
})
