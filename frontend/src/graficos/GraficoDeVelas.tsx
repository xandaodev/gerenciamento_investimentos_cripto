import { CandlestickSeries, type IChartApi, type ISeriesApi, type UTCTimestamp } from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { cores } from '../estilos/tokens'
import { criarGrafico } from './tema'

export interface VelaDoGrafico {
  readonly time: UTCTimestamp
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
}

interface Propriedades {
  // em ordem estritamente crescente de tempo (emOrdemCrescente)
  readonly velas: readonly VelaDoGrafico[]
  // o que o gráfico mostra, para o leitor de tela (role="img")
  readonly descricao: string
  // a altura vem do CSS de quem usa (o gráfico ocupa o contêiner inteiro)
  readonly className: string | undefined
}

// Mini gráfico de velas (DESIGN.md §4): corpo e pavio em up/down, sem eixos,
// grade, cursor, rolagem nem zoom. É um resumo visual; os números ficam no card
// e na tabela dos dados.
export function GraficoDeVelas({ velas, descricao, className }: Propriedades) {
  const conteinerRef = useRef<HTMLDivElement>(null)
  const graficoRef = useRef<IChartApi | null>(null)
  const serieRef = useRef<ISeriesApi<'Candlestick'> | null>(null)

  useEffect(() => {
    const conteiner = conteinerRef.current
    if (!conteiner) return
    const grafico = criarGrafico(conteiner, {
      handleScroll: false,
      handleScale: false,
      grid: { vertLines: { visible: false }, horzLines: { visible: false } },
      rightPriceScale: { visible: false },
      timeScale: { visible: false, fixLeftEdge: true, fixRightEdge: true },
      crosshair: {
        vertLine: { visible: false, labelVisible: false },
        horzLine: { visible: false, labelVisible: false },
      },
    })
    const serie = grafico.addSeries(CandlestickSeries, {
      upColor: cores.up,
      downColor: cores.down,
      borderUpColor: cores.up,
      borderDownColor: cores.down,
      wickUpColor: cores.up,
      wickDownColor: cores.down,
      priceLineVisible: false,
      lastValueVisible: false,
    })
    graficoRef.current = grafico
    serieRef.current = serie
    return () => {
      grafico.remove()
      graficoRef.current = null
      serieRef.current = null
    }
  }, [])

  useEffect(() => {
    serieRef.current?.setData([...velas])
    graficoRef.current?.timeScale().fitContent()
  }, [velas])

  return <div ref={conteinerRef} role="img" aria-label={descricao} className={className} />
}
