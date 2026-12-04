import { describe, expect, it } from 'vitest'

import { Decimal } from '../formatacao/decimal'
import { dividirComCasas, Exato, percentual } from './aritmetica'
import { aplicarVenda, posicaoDe, precoMedio, SEM_POSICAO, valorBruto } from './posicao'
import { precoDoAtalho, quantidadeDaFatia } from './simulacoes'

// As contas da compra, da venda e das simulações, com os valores do BigDecimal
// do Java, estão nos casos compartilhados (contratos/simulacoes/*.json, que o
// casos-compartilhados.test.ts roda). Aqui ficam as partes que só o frontend
// tem. Comparados pelo valor: o Java guarda zeros à direita ("3023.6460")
function igual(valor: Decimal | null, esperado: string) {
  expect(valor?.equals(esperado), `${valor?.toFixed() ?? 'nulo'} deveria ser ${esperado}`).toBe(true)
}

describe('precoMedio, valorBruto e aplicarVenda', () => {
  it('não inventa preço médio sem saldo', () => {
    expect(precoMedio(SEM_POSICAO)).toBeNull()
    expect(precoMedio(posicaoDe('0', '0'))).toBeNull()
  })

  it('multiplica a quantidade pelo preço sem arredondar', () => {
    igual(
      valorBruto({ quantidade: '0.123456789012345678', precoUnitario: '99999999999999999999.999999999999999999' }),
      '12345678901234567799.999999999999999999876543210987654322',
    )
  })

  it('dá o custo da parte vendida exato, mesmo com o custo acima de 34 dígitos', () => {
    const custo = '111111111011111111010.987654321098765432876543210987654322'
    const venda = aplicarVenda(posicaoDe('3', custo), { quantidade: '1', precoUnitario: '1', taxa: '0' })
    if (venda === null) throw new Error('A venda cabe no saldo.')
    // o que saiu mais o que ficou é o custo de antes, sem perder dígito
    expect(new Exato(venda.custoDaParteVendida).plus(venda.posicao.custoTotal).toFixed()).toBe(custo)
    // a subtração no Decimal de 34 dígitos arredondaria
    expect(new Decimal(custo).minus(venda.posicao.custoTotal).equals(venda.custoDaParteVendida)).toBe(false)
    expect(new Exato(venda.valorRecebido).minus(venda.custoDaParteVendida).equals(venda.lucroRealizado)).toBe(true)
  })

  it('não muda o valor ao trocar a precisão do Decimal', () => {
    // o construtor do decimal.js não arredonda: o custo exato sobrevive à volta
    // para o Decimal de 34 dígitos
    const longo = '111111111011111111010.987654321098765432876543210987654322'
    expect(new Decimal(longo).toFixed()).toBe(longo)
  })
})

describe('dividirComCasas', () => {
  it('arredonda o quociente exato uma vez só, como o BigDecimal.divide(divisor, casas, HALF_UP)', () => {
    // 1,2345678949999999999999999999999999999 ÷ 1: com 34 dígitos HALF_UP antes
    // das 8 casas, viraria 1,234567895 e depois 1,23456790
    const dividendo = '1.2345678949999999999999999999999999999'
    expect(new Decimal(dividendo).dividedBy(1).toDecimalPlaces(8).toFixed()).toBe('1.2345679')
    igual(dividirComCasas(dividendo, '1', 8), '1.23456789')
  })

  it('arredonda a metade para longe do zero (HALF_UP), nos dois sinais', () => {
    igual(dividirComCasas('5', '2', 0), '3')
    igual(dividirComCasas('-5', '2', 0), '-3')
    igual(dividirComCasas('1', '3', 8), '0.33333333')
    igual(dividirComCasas('2', '3', 8), '0.66666667')
  })

  it('dá o percentual com 8 casas', () => {
    igual(percentual('1', '3'), '33.33333333')
    igual(percentual('-0.0000000001', '2'), '-0.00000001')
  })
})

describe('atalhos e fatias das simulações', () => {
  it('o atalho multiplica a cotação sem arredondar', () => {
    igual(precoDoAtalho('68420', 25), '85525')
    igual(precoDoAtalho('68420', -20), '54736')
    igual(precoDoAtalho('16.42', 10), '18.062')
    igual(precoDoAtalho('0.0000012345', 100), '0.000002469')
  })

  it('o atalho fica nas 18 casas que o campo aceita', () => {
    igual(precoDoAtalho('0.000000000000000013', -10), '0.000000000000000012')
    igual(precoDoAtalho('0.000000000000000015', -10), '0.000000000000000014')
  })

  it('a fatia é cortada para baixo nas 18 casas, e 100% é o saldo exato', () => {
    igual(quantidadeDaFatia('0.0412', 25), '0.0103')
    igual(quantidadeDaFatia('0.000000000000000019', 5), '0')
    igual(quantidadeDaFatia('0.000000000000000039', 5), '0.000000000000000001')
    igual(quantidadeDaFatia('12345678901234567890.123456789012345678', 100), '12345678901234567890.123456789012345678')
  })
})
