import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { UTCTimestamp } from 'lightweight-charts'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DadosDoGrafico } from './DadosDoGrafico'
import { GraficoDeArea } from './GraficoDeArea'
import { GraficoDeVelas } from './GraficoDeVelas'

// O jsdom não tem canvas: o createChart é trocado por um falso, que guarda as
// opções e os dados recebidos. O resto da biblioteca (séries, enums) é o real
const falso = vi.hoisted(() => {
  const serie = { setData: vi.fn() }
  const grafico = {
    addSeries: vi.fn(() => serie),
    applyOptions: vi.fn(),
    timeScale: vi.fn(() => ({ fitContent: vi.fn() })),
    remove: vi.fn(),
  }
  return { serie, grafico, createChart: vi.fn(() => grafico) }
})

vi.mock('lightweight-charts', async (original) => ({
  ...(await original<typeof import('lightweight-charts')>()),
  createChart: falso.createChart,
}))

beforeEach(() => {
  vi.clearAllMocks()
})

const t = (segundos: number) => segundos as UTCTimestamp

describe('GraficoDeArea', () => {
  it('cria o gráfico com o tema (sem o logo), passa os pontos e se desfaz ao sair', () => {
    const pontos = [
      { time: t(10), value: 1 },
      { time: t(20), value: 2 },
    ]
    const { unmount } = render(
      <GraficoDeArea
        pontos={pontos}
        descricao="Evolução do patrimônio"
        comHora={false}
        formatarValor={String}
        className={undefined}
      />,
    )

    expect(screen.getByRole('img', { name: 'Evolução do patrimônio' })).toBeInTheDocument()
    const [, opcoes] = falso.createChart.mock.calls[0] as unknown as [HTMLElement, { layout: { attributionLogo: boolean } }]
    expect(opcoes.layout.attributionLogo).toBe(false)
    expect(falso.serie.setData).toHaveBeenLastCalledWith(pontos)
    expect(falso.grafico.applyOptions).toHaveBeenCalledWith(
      expect.objectContaining({ timeScale: { timeVisible: false } }),
    )

    unmount()
    expect(falso.grafico.remove).toHaveBeenCalledOnce()
  })
})

describe('GraficoDeVelas', () => {
  it('cria o gráfico sem eixos e passa as velas', () => {
    const velas = [{ time: t(10), open: 1, high: 3, low: 0.5, close: 2 }]
    render(<GraficoDeVelas velas={velas} descricao="Velas diárias de BTC/USDT" className={undefined} />)

    expect(screen.getByRole('img', { name: 'Velas diárias de BTC/USDT' })).toBeInTheDocument()
    const [, opcoes] = falso.createChart.mock.calls[0] as unknown as [
      HTMLElement,
      { layout: { attributionLogo: boolean }; rightPriceScale: { visible: boolean } },
    ]
    expect(opcoes.layout.attributionLogo).toBe(false)
    expect(opcoes.rightPriceScale.visible).toBe(false)
    expect(falso.serie.setData).toHaveBeenLastCalledWith(velas)
  })
})

describe('DadosDoGrafico', () => {
  it('monta a tabela só quando aberta, com a primeira coluna como cabeçalho da linha', async () => {
    const usuario = userEvent.setup()
    render(
      <DadosDoGrafico
        rotulo="Ver os dados do gráfico"
        legenda="Evolução do patrimônio"
        colunas={[{ titulo: 'Dia' }, { titulo: 'Valor', numerica: true }]}
        linhas={[['02/12/2026', 'R$ 10,00']]}
      />,
    )

    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await usuario.click(screen.getByText('Ver os dados do gráfico'))

    const tabela = await screen.findByRole('table', { name: 'Evolução do patrimônio' })
    expect(tabela).toBeInTheDocument()
    expect(screen.getByRole('rowheader', { name: '02/12/2026' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'R$ 10,00' })).toBeInTheDocument()
  })
})
