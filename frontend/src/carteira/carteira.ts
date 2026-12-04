// Cálculos das telas da carteira (Visão geral e Ativos) sobre o resumo da API,
// sem React. Nenhum cálculo
// financeiro novo: só somas, ordem e proporções dos valores que o backend já
// calculou, em Decimal. O number só aparece nos pontos dos gráficos, que o
// canvas precisa para desenhar.
import type { PontoDoPatrimonio, PosicaoDaCarteira, ResumoDaCarteira, Vela } from '../api/gerado/modelos'
import { Decimal } from '../formatacao/decimal'
import { emOrdemCrescente, tempoEmUtc, tempoNoFusoLocal } from '../graficos/eixo-do-tempo'
import type { PontoDaArea } from '../graficos/GraficoDeArea'
import type { VelaDoGrafico } from '../graficos/GraficoDeVelas'

// o USDT é a moeda de referência: não tem par nem velas (a API responde 400)
export const MOEDA_SEM_VELAS = 'USDT'

const ZERO = new Decimal(0)

// Sem nenhuma transação: nem posição aberta, nem ativo já vendido por inteiro
export function carteiraVazia(resumo: ResumoDaCarteira): boolean {
  return (resumo.ativos ?? []).length === 0 && (resumo.encerrados ?? []).length === 0
}

// Total investido: o custo das posições abertas, pelo preço pago, com as taxas.
// É a soma do custoTotal exato de cada posição, o mesmo custoDasPosicoes do
// GET /api/v1/carteira/totais, mas do mesmo resumo que dá o patrimônio
export function custoDasPosicoes(ativos: readonly PosicaoDaCarteira[]): Decimal {
  return ativos.reduce((soma, ativo) => soma.plus(ativo.custoTotal ?? ZERO), ZERO)
}

function valorDe(ativo: PosicaoDaCarteira): Decimal | null {
  return ativo.valorAtual === null || ativo.valorAtual === undefined ? null : new Decimal(ativo.valorAtual)
}

// Do maior valor para o menor; os sem cotação no fim, por ticker
export function ordenarPorValor(ativos: readonly PosicaoDaCarteira[]): PosicaoDaCarteira[] {
  return [...ativos].sort((a, b) => {
    const valorA = valorDe(a)
    const valorB = valorDe(b)
    if (valorA !== null && valorB !== null) {
      const comparacao = valorB.comparedTo(valorA)
      if (comparacao !== 0) return comparacao
    } else if (valorA !== null) {
      return -1
    } else if (valorB !== null) {
      return 1
    }
    return (a.ticker ?? '').localeCompare(b.ticker ?? '')
  })
}

// Fatia do patrimônio em percentual (12.5 = 12,5%). Nula sem cotação ou com o
// patrimônio zerado: nunca uma fatia inventada
export function alocacaoPercentual(ativo: PosicaoDaCarteira, valorTotal: string | undefined): Decimal | null {
  const valor = valorDe(ativo)
  if (valor === null || valorTotal === undefined) return null
  const total = new Decimal(valorTotal)
  if (!total.greaterThan(0)) return null
  return valor.dividedBy(total).times(100)
}

// As posições dos mini gráficos de velas: as maiores pelo valor atual, com
// cotação e com par na Binance (até a 3.2 deixar a pessoa escolher)
export function maioresPosicoes(ativos: readonly PosicaoDaCarteira[], quantidade = 2): PosicaoDaCarteira[] {
  return ordenarPorValor(ativos)
    .filter((ativo) => valorDe(ativo) !== null && ativo.ticker !== MOEDA_SEM_VELAS)
    .slice(0, quantidade)
}

// Pontos do gráfico de patrimônio, no fuso de quem vê, em ordem crescente
export function serieDoPatrimonio(pontos: readonly PontoDoPatrimonio[]): PontoDaArea[] {
  const validos = pontos.filter(
    (ponto): ponto is PontoDoPatrimonio & { instante: string; valor: string } =>
      ponto.instante !== undefined && ponto.valor !== undefined,
  )
  return emOrdemCrescente(
    validos.map((ponto) => ({ time: tempoNoFusoLocal(ponto.instante), value: new Decimal(ponto.valor).toNumber() })),
  )
}

type VelaCompleta = Required<Pick<Vela, 'abertaEm' | 'abertura' | 'maxima' | 'minima' | 'fechamento'>>

function velaCompleta(vela: Vela): vela is Vela & VelaCompleta {
  return (
    vela.abertaEm !== undefined &&
    vela.abertura !== undefined &&
    vela.maxima !== undefined &&
    vela.minima !== undefined &&
    vela.fechamento !== undefined
  )
}

// Velas do gráfico. As de um dia ou mais (1d, 1w, 1M) ficam no dia UTC da
// Binance (decisão AK), sem deslocar; as de horas e minutos, no fuso de quem vê
export function velasDoGrafico(velas: readonly Vela[], noFusoLocal = false): VelaDoGrafico[] {
  const tempo = noFusoLocal ? tempoNoFusoLocal : tempoEmUtc
  return emOrdemCrescente(
    velas.filter(velaCompleta).map((vela) => ({
      time: tempo(vela.abertaEm),
      open: new Decimal(vela.abertura).toNumber(),
      high: new Decimal(vela.maxima).toNumber(),
      low: new Decimal(vela.minima).toNumber(),
      close: new Decimal(vela.fechamento).toNumber(),
    })),
  )
}

export interface Extremos {
  readonly primeiro: Decimal
  readonly ultimo: Decimal
  readonly minimo: Decimal
  readonly maximo: Decimal
}

// Primeiro, último, menor e maior de uma série de valores em texto, para a
// descrição dos gráficos. Nulo numa série vazia
export function extremos(valores: readonly string[]): Extremos | null {
  const [primeiro, ...resto] = valores.map((valor) => new Decimal(valor))
  if (primeiro === undefined) return null
  let minimo = primeiro
  let maximo = primeiro
  for (const valor of resto) {
    if (valor.lessThan(minimo)) minimo = valor
    if (valor.greaterThan(maximo)) maximo = valor
  }
  return { primeiro, ultimo: resto.at(-1) ?? primeiro, minimo, maximo }
}
