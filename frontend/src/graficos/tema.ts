// Tema dos gráficos do lightweight-charts (decisão AG) com as cores do
// DESIGN.md. Toda criação de gráfico passa por criarGrafico, que garante:
// - attributionLogo desligado: o logo injeta um <style> que a CSP
//   (style-src 'self') bloqueia; a atribuição fica no rodapé do app
//   (AtribuicaoTradingView)
// - fontes, cores, grade e bordas do sistema "terminal gelo"
import {
  ColorType,
  createChart,
  type ChartOptions,
  type DeepPartial,
  type IChartApi,
} from 'lightweight-charts'

import { cores, fontes } from '../estilos/tokens'

export function opcoesDoGrafico(extras: DeepPartial<ChartOptions> = {}): DeepPartial<ChartOptions> {
  return {
    autoSize: true,
    ...extras,
    layout: {
      background: { type: ColorType.Solid, color: cores.surface },
      textColor: cores.textMuted,
      fontFamily: fontes.mono,
      fontSize: 11,
      ...extras.layout,
      // por último: nenhuma tela consegue religar o logo
      attributionLogo: false,
    },
    grid: {
      vertLines: { color: cores.chartGrid },
      horzLines: { color: cores.chartGrid },
      ...extras.grid,
    },
    rightPriceScale: { borderColor: cores.border, ...extras.rightPriceScale },
    timeScale: { borderColor: cores.border, ...extras.timeScale },
  }
}

export function criarGrafico(conteiner: HTMLElement, extras?: DeepPartial<ChartOptions>): IChartApi {
  return createChart(conteiner, opcoesDoGrafico(extras))
}
