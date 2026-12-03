import { AreaSeries, type IChartApi, type ISeriesApi, type Time, type UTCTimestamp } from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { cores } from '../estilos/tokens'
import { marcaDoEixo, rotuloDoPonto } from './eixo-do-tempo'
import { comOpacidade, criarGrafico } from './tema'

export interface PontoDaArea {
  readonly time: UTCTimestamp
  readonly value: number
}

interface Propriedades {
  // em ordem estritamente crescente de tempo (emOrdemCrescente)
  readonly pontos: readonly PontoDaArea[]
  // o que o gráfico mostra, para o leitor de tela (role="img")
  readonly descricao: string
  // série por hora: o cursor mostra a hora, não só o dia
  readonly comHora: boolean
  // rótulo do eixo dos valores e do cursor
  readonly formatarValor: (valor: number) => string
  // a altura vem do CSS de quem usa (o gráfico ocupa o contêiner inteiro)
  readonly className: string | undefined
}

// Linha da carteira com a área sob ela (DESIGN.md §2), sem rolagem nem zoom: o
// período vem dos botões da tela. Os valores chegam como number só para o canvas
// posicionar a linha; o texto que a pessoa lê vem da API (a tabela dos dados) ou
// do formatarValor.
export function GraficoDeArea({ pontos, descricao, comHora, formatarValor, className }: Propriedades) {
  const conteinerRef = useRef<HTMLDivElement>(null)
  const graficoRef = useRef<IChartApi | null>(null)
  const serieRef = useRef<ISeriesApi<'Area'> | null>(null)

  useEffect(() => {
    const conteiner = conteinerRef.current
    if (!conteiner) return
    const grafico = criarGrafico(conteiner, {
      handleScroll: false,
      handleScale: false,
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, tickMarkFormatter: marcaDoEixo },
      grid: { vertLines: { visible: false } },
    })
    const serie = grafico.addSeries(AreaSeries, {
      lineColor: cores.accent,
      lineWidth: 2,
      topColor: comOpacidade(cores.accent, 0.08),
      bottomColor: comOpacidade(cores.accent, 0.08),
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
    graficoRef.current?.applyOptions({
      localization: {
        locale: 'pt-BR',
        priceFormatter: formatarValor,
        timeFormatter: (tempo: Time) => rotuloDoPonto(tempo, comHora),
      },
      timeScale: { timeVisible: comHora },
    })
  }, [formatarValor, comHora])

  useEffect(() => {
    serieRef.current?.setData([...pontos])
    graficoRef.current?.timeScale().fitContent()
  }, [pontos])

  return <div ref={conteinerRef} role="img" aria-label={descricao} className={className} />
}
