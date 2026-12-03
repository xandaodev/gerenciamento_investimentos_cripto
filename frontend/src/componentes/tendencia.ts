import { Decimal, type ValorDecimal } from '../formatacao/decimal'
import estilos from './tendencia.module.css'

// Cor de alta ou baixa de um valor com sinal (PNL, variação). A cor só reforça:
// o "+" ou o "−" já está no texto (DESIGN.md §2). Zero, nulo ou o que arredonda
// para zero nas casas mostradas fica sem cor.
export function classeDaTendencia(valor: ValorDecimal | null | undefined, casas = 2): string | undefined {
  if (valor === null || valor === undefined) return undefined
  const arredondado = new Decimal(valor).toDecimalPlaces(casas)
  if (arredondado.isZero()) return undefined
  return arredondado.isNegative() ? estilos.baixa : estilos.alta
}
