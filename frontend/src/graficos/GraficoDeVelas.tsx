import {
  CandlestickSeries,
  LineStyle,
  type AutoscaleInfo,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { cores } from '../estilos/tokens'
import { marcaDoEixo, rotuloDoPonto } from './eixo-do-tempo'
import { criarGrafico } from './tema'

export interface VelaDoGrafico {
  readonly time: UTCTimestamp
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
}

// O gráfico completo da tela do ativo: eixos, cursor e a linha do preço médio
export interface DetalhesDoGrafico {
  // velas de horas ou minutos: o eixo e o cursor mostram a hora
  readonly comHora: boolean
  // rótulo do eixo dos preços e do cursor
  readonly formatarPreco: (valor: number) => string
  // linha tracejada do preço médio do usuário; nula sem posição
  readonly precoMedio: number | null
}

interface Propriedades {
  // em ordem estritamente crescente de tempo (emOrdemCrescente)
  readonly velas: readonly VelaDoGrafico[]
  // o que o gráfico mostra, para o leitor de tela (role="img")
  readonly descricao: string
  // a altura vem do CSS de quem usa (o gráfico ocupa o contêiner inteiro)
  readonly className: string | undefined
  // sem detalhes, o mini gráfico da Visão geral
  readonly detalhes?: DetalhesDoGrafico
}

export const ROTULO_DO_PRECO_MEDIO = 'seu preço médio'

// A escala automática inclui o preço médio: a linha fica sempre à vista, mesmo
// com o preço longe dele (DESIGN.md §4)
export function escalaComPrecoMedio(original: AutoscaleInfo | null, precoMedio: number | null): AutoscaleInfo | null {
  const faixa = original?.priceRange
  if (!original || !faixa || precoMedio === null) return original
  return {
    ...original,
    priceRange: {
      minValue: Math.min(faixa.minValue, precoMedio),
      maxValue: Math.max(faixa.maxValue, precoMedio),
    },
  }
}

// Gráfico de velas (DESIGN.md §4): corpo e pavio em up/down. O mini (Visão
// geral) não tem eixos, grade, cursor, rolagem nem zoom: é um resumo visual, e
// os números ficam no card e na tabela dos dados. O completo (tela do ativo) tem
// eixos, cursor e a linha tracejada do preço médio, ainda sem rolagem nem zoom:
// o intervalo vem dos botões da tela.
export function GraficoDeVelas({ velas, descricao, className, detalhes }: Propriedades) {
  const conteinerRef = useRef<HTMLDivElement>(null)
  const graficoRef = useRef<IChartApi | null>(null)
  const serieRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const completo = detalhes !== undefined

  useEffect(() => {
    const conteiner = conteinerRef.current
    if (!conteiner) return
    const grafico = criarGrafico(
      conteiner,
      completo
        ? {
            handleScroll: false,
            handleScale: false,
            rightPriceScale: { borderVisible: false },
            timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, tickMarkFormatter: marcaDoEixo },
            grid: { vertLines: { visible: false } },
          }
        : {
            handleScroll: false,
            handleScale: false,
            grid: { vertLines: { visible: false }, horzLines: { visible: false } },
            rightPriceScale: { visible: false },
            timeScale: { visible: false, fixLeftEdge: true, fixRightEdge: true },
            crosshair: {
              vertLine: { visible: false, labelVisible: false },
              horzLine: { visible: false, labelVisible: false },
            },
          },
    )
    const serie = grafico.addSeries(CandlestickSeries, {
      upColor: cores.up,
      downColor: cores.down,
      borderUpColor: cores.up,
      borderDownColor: cores.down,
      wickUpColor: cores.up,
      wickDownColor: cores.down,
      priceLineVisible: false,
      lastValueVisible: completo,
    })
    graficoRef.current = grafico
    serieRef.current = serie
    return () => {
      grafico.remove()
      graficoRef.current = null
      serieRef.current = null
    }
  }, [completo])

  const comHora = detalhes?.comHora ?? false
  const formatarPreco = detalhes?.formatarPreco
  useEffect(() => {
    if (formatarPreco === undefined) return
    graficoRef.current?.applyOptions({
      localization: {
        locale: 'pt-BR',
        priceFormatter: formatarPreco,
        timeFormatter: (tempo: Time) => rotuloDoPonto(tempo, comHora),
      },
      timeScale: { timeVisible: comHora },
    })
  }, [formatarPreco, comHora, completo])

  const precoMedio = detalhes?.precoMedio ?? null
  useEffect(() => {
    const serie = serieRef.current
    if (!serie || !completo) return
    serie.applyOptions({
      autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => escalaComPrecoMedio(original(), precoMedio),
    })
    if (precoMedio === null) return
    const linha: IPriceLine = serie.createPriceLine({
      price: precoMedio,
      color: cores.textMuted,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      axisLabelColor: cores.textMuted,
      axisLabelTextColor: cores.onAccent,
      title: ROTULO_DO_PRECO_MEDIO,
    })
    return () => {
      // ao sair da tela, o gráfico (e a série) já foi desfeito pelo efeito que o
      // criou, declarado antes: tirar a linha dele lançaria "Object is disposed"
      if (serieRef.current === serie) serie.removePriceLine(linha)
    }
  }, [precoMedio, completo])

  useEffect(() => {
    serieRef.current?.setData([...velas])
    graficoRef.current?.timeScale().fitContent()
  }, [velas, completo])

  return <div ref={conteinerRef} role="img" aria-label={descricao} className={className} />
}
