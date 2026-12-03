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

// "#8fd3e8" com opacidade 0.08 → "rgba(143, 211, 232, 0.08)": a área sob a
// linha da carteira (DESIGN.md §2). Cor chapada, sem gradiente
export function comOpacidade(corHex: string, opacidade: number): string {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(corHex)
  if (!hex) throw new Error(`Cor inválida: ${corHex}`)
  const [, r = '0', g = '0', b = '0'] = hex
  return `rgba(${String(parseInt(r, 16))}, ${String(parseInt(g, 16))}, ${String(parseInt(b, 16))}, ${String(opacidade)})`
}

export function criarGrafico(conteiner: HTMLElement, extras?: DeepPartial<ChartOptions>): IChartApi {
  return createChart(conteiner, opcoesDoGrafico(extras))
}
