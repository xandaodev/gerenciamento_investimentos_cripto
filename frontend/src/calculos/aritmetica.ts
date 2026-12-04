// A aritmética do BigDecimal do backend em decimal.js, para as contas de
// calculos/ darem o mesmo número do Java até a última casa (decisão F). Os
// casos de contratos/simulacoes/*.json conferem os dois lados.
//
// - BigDecimal.add, subtract e multiply, sem MathContext, são exatos. O Decimal
//   da formatação arredondaria cada um a 34 dígitos: aqui eles usam o Exato.
// - divide(divisor, MathContext(34, HALF_UP)) é o dividedBy do Decimal da
//   formatação (34 dígitos significativos, HALF_UP).
// - divide(divisor, casas, HALF_UP) é dividirComCasas.
import { Decimal, type ValorDecimal } from '../formatacao/decimal'

// Somas, subtrações e multiplicações exatas em 200 dígitos. Quantidades e
// preços têm até 38 (o DECIMAL(38, 18) do banco), mas o custo acumulado pode
// passar disso: soma valores com até 36 casas e, depois de uma venda parcial,
// guarda 34 dígitos em qualquer escala (um caso de compra.json tem 57). Com o
// preço médio de pelo menos 10^-18, o custo fica acima de 10^-36 e tem perto
// de 110 dígitos no pior caso; vezes um saldo de 38, ainda cabe nos 200
export const Exato = Decimal.clone({ precision: 200 })

// O quociente cortado (para baixo) com 200 dígitos, antes do arredondamento
// nas casas pedidas
const DivisaoCortada = Decimal.clone({ precision: 200, rounding: Decimal.ROUND_DOWN })

// dividendo ÷ divisor com `casas` casas decimais e HALF_UP, como o
// BigDecimal.divide(divisor, casas, RoundingMode.HALF_UP): o quociente exato
// arredondado uma vez só. Arredondar o quociente duas vezes (34 dígitos e
// depois as casas) poderia mudar a última casa: 1,2345678949999… viraria
// 1,234567895 e então 1,23456790. Cortar com 200 dígitos não chega a criar
// uma metade que não existe, porque a metade das casas pedidas cabe nesses
// 200 dígitos (com quocientes de até 10^150, muito acima dos da carteira)
export function dividirComCasas(dividendo: ValorDecimal, divisor: ValorDecimal, casas: number): Decimal {
  return new Decimal(new DivisaoCortada(dividendo).dividedBy(divisor).toDecimalPlaces(casas, Decimal.ROUND_HALF_UP))
}

// Percentuais das simulações: (parte ÷ base) × 100 com 8 casas e HALF_UP, como
// o CarteiraService.percentual (e os percentuais do resumo)
export const CASAS_DO_PERCENTUAL = 8

export function percentual(parte: ValorDecimal, base: ValorDecimal): Decimal {
  return dividirComCasas(new Exato(parte).times(100), base, CASAS_DO_PERCENTUAL)
}
