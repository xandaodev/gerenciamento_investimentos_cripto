// Conversão dos valores da API (em USDT, tratado como dólar) para a moeda
// exibida, pela PTAX de venda do boletim mais recente (DESIGN.md §3). É a mesma
// taxa que o backend usa na série em BRL, aplicada aqui aos valores atuais.
import { useCallback } from 'react'

import { useObterCambioUsdBrl } from '../api/gerado/criptovision'
import { Decimal, type ValorDecimal } from '../formatacao/decimal'
import type { MoedaDeExibicao } from '../formatacao/formatacao'
import { useMoeda } from './moeda'

// A PTAX sai uma vez por dia útil: meia hora sem buscar de novo é folga
const VALIDADE_DO_CAMBIO_MS = 30 * 60_000

export function useCambio() {
  return useObterCambioUsdBrl({ query: { staleTime: VALIDADE_DO_CAMBIO_MS } })
}

// Converte um valor em dólar; null quando a taxa não existe (ainda não chegou,
// ou a API falhou). Nunca converte com taxa zero ou inventada.
export function converterDeDolar(
  valorEmDolar: ValorDecimal,
  moeda: MoedaDeExibicao,
  venda: string | undefined,
): Decimal | null {
  if (moeda === 'USD') return new Decimal(valorEmDolar)
  if (venda === undefined) return null
  const taxa = new Decimal(venda)
  if (!taxa.greaterThan(0)) return null
  return new Decimal(valorEmDolar).times(taxa)
}

export interface Conversao {
  readonly moeda: MoedaDeExibicao
  readonly converter: (valorEmDolar: ValorDecimal) => Decimal | null
}

export function useConversao(): Conversao {
  const { moeda } = useMoeda()
  const { data: cambio } = useCambio()
  const venda = cambio?.venda
  const converter = useCallback((valor: ValorDecimal) => converterDeDolar(valor, moeda, venda), [moeda, venda])
  return { moeda, converter }
}
