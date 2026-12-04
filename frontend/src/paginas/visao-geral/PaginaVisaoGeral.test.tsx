import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { EvolucaoDoPatrimonio, ResumoDaCarteira, VelasDoAtivo } from '../../api/gerado/modelos'
import { CHAVE_DA_MOEDA } from '../../moeda/moeda'
import { RESUMO_VAZIO, renderizarApp, respostaJson, simularApi } from '../../testes/renderizar'

// O jsdom não tem canvas: os gráficos viram um elemento com a mesma descrição
// (role="img") e a quantidade de pontos. Os componentes reais têm o próprio
// teste (graficos.test.tsx)
vi.mock('../../graficos/GraficoDeArea', () => ({
  GraficoDeArea: ({ descricao, pontos }: { descricao: string; pontos: readonly unknown[] }) => (
    <div role="img" aria-label={descricao} data-pontos={pontos.length} />
  ),
}))
vi.mock('../../graficos/GraficoDeVelas', () => ({
  GraficoDeVelas: ({ descricao, velas }: { descricao: string; velas: readonly unknown[] }) => (
    <div role="img" aria-label={descricao} data-velas={velas.length} />
  ),
}))

afterEach(() => {
  vi.useRealTimers()
})

// Valores em USDT; a PTAX de venda do CAMBIO_PADRAO é 5,40
const RESUMO: ResumoDaCarteira = {
  ativos: [
    {
      ticker: 'ETH',
      saldo: '0.85',
      precoMedio: '3120',
      custoTotal: '2652',
      precoAtual: '2985',
      valorAtual: '2537.25',
      pnlNaoRealizado: '-114.75',
      pnlPercentual: '-4.33',
      pnlRealizado: '0',
      pnlTotal: '-114.75',
      variacao24hPercentual: '-1.42',
      cotacaoDisponivel: true,
      cotacaoDesatualizada: false,
      cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
    },
    {
      ticker: 'LINK',
      saldo: '142.5',
      precoMedio: '13.8',
      custoTotal: '1966.5',
      precoAtual: null,
      valorAtual: null,
      pnlNaoRealizado: null,
      pnlPercentual: null,
      pnlRealizado: '0',
      pnlTotal: null,
      variacao24hPercentual: null,
      cotacaoDisponivel: false,
      cotacaoDesatualizada: false,
      cotacaoAtualizadaEm: null,
    },
    {
      ticker: 'USDT',
      saldo: '820',
      precoMedio: '1',
      custoTotal: '820',
      precoAtual: '1',
      valorAtual: '820',
      pnlNaoRealizado: '0',
      pnlPercentual: '0',
      pnlRealizado: '0',
      pnlTotal: '0',
      variacao24hPercentual: '0',
      cotacaoDisponivel: true,
      cotacaoDesatualizada: false,
      cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
    },
    {
      ticker: 'BTC',
      saldo: '0.0412',
      precoMedio: '61250',
      custoTotal: '2523.5',
      precoAtual: '68420',
      valorAtual: '2818.904',
      pnlNaoRealizado: '295.404',
      pnlPercentual: '11.7',
      pnlRealizado: '312.4',
      pnlTotal: '607.804',
      variacao24hPercentual: '2.31',
      cotacaoDisponivel: true,
      cotacaoDesatualizada: true,
      cotacaoAtualizadaEm: '2026-12-03T17:20:00Z',
    },
  ],
  ativosSemCotacao: ['LINK'],
  cotacoesAtualizadasEm: '2026-12-03T17:20:00Z',
  cotacoesParciais: true,
  encerrados: [],
  moeda: 'USDT',
  valorTotal: '6176.154',
  variacao24hValor: '27.9',
  variacao24hPercentual: '0.45',
  pnlNaoRealizado: '180.654',
  pnlRealizado: '312.4',
  pnlTotal: '493.054',
}

const EVOLUCAO: EvolucaoDoPatrimonio = {
  moeda: 'BRL',
  periodo: '30D',
  pontos: [
    { instante: '2026-12-02T00:00:00Z', valor: '30000', custo: '40000', estimado: false },
    { instante: '2026-12-03T00:00:00Z', valor: '31000', custo: '40000', estimado: true },
    { instante: '2026-12-03T17:32:10Z', valor: '33351.2316', custo: '42994.8', estimado: false },
  ],
}

function velasDe(ticker: string): VelasDoAtivo {
  return {
    ticker,
    intervalo: '1d',
    moeda: 'USDT',
    obtidasEm: '2026-12-03T17:00:00Z',
    desatualizadas: false,
    velas: [
      { abertaEm: '2026-12-01T00:00:00Z', abertura: '67000', maxima: '69000', minima: '66000', fechamento: '68000', volume: '1' },
      { abertaEm: '2026-12-02T00:00:00Z', abertura: '68000', maxima: '70000', minima: '67500', fechamento: '68420', volume: '1' },
    ],
  }
}

function simularCarteira(extras: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/v1/carteira/resumo': () => respostaJson(RESUMO),
    '/api/v1/carteira/evolucao': () => respostaJson(EVOLUCAO),
    '/api/v1/ativos/BTC/velas': () => respostaJson(velasDe('BTC')),
    '/api/v1/ativos/ETH/velas': () => respostaJson(velasDe('ETH')),
    ...extras,
  })
}

// O nome acessível não junta espaços como o getByText: o símbolo da moeda vem
// separado do número por um espaço sem quebra, como na tela
function comEspacoFixo(texto: string): string {
  return texto.replace(/(R\$|US\$) /g, '$1 ')
}

// os endereços chamados, com a query
function chamadas(fetchFalso: ReturnType<typeof simularApi>): string[] {
  return fetchFalso.mock.calls.map(([entrada]) =>
    typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url,
  )
}

async function abrirVisaoGeral() {
  const app = renderizarApp({ caminho: '/' })
  await screen.findByText('Patrimônio em cripto')
  return app
}

function metrica(nome: string): HTMLElement {
  const rotulo = screen.getByText(nome, { selector: 'dt' })
  const valor = rotulo.nextElementSibling
  if (!(valor instanceof HTMLElement)) throw new Error(`sem valor para ${nome}`)
  return valor
}

describe('Visão geral', () => {
  it('mostra o patrimônio, a variação de 24 horas e as métricas em reais', async () => {
    simularCarteira()
    await abrirVisaoGeral()

    expect(await screen.findByText('R$ 33.351,23')).toBeInTheDocument()
    expect(screen.getByText('+R$ 150,66')).toBeInTheDocument()
    expect(screen.getByText('(+0,45%)')).toBeInTheDocument()
    // total investido: o custo exato de todas as posições, inclusive a sem cotação
    expect(metrica('Total investido')).toHaveTextContent('R$ 42.994,80')
    expect(metrica('PNL não realizado')).toHaveTextContent('+R$ 975,53')
    expect(metrica('PNL realizado')).toHaveTextContent('+R$ 1.686,96')
    expect(metrica('PNL total (histórico)')).toHaveTextContent('+R$ 2.662,49')
  })

  it('em dólar, mostra os valores da API sem conversão e pede a evolução em USD', async () => {
    localStorage.setItem(CHAVE_DA_MOEDA, 'USD')
    const fetchFalso = simularCarteira()
    await abrirVisaoGeral()

    expect(await screen.findByText('US$ 6.176,15')).toBeInTheDocument()
    expect(metrica('Total investido')).toHaveTextContent('US$ 7.962,00')
    await waitFor(() => {
      expect(chamadas(fetchFalso)).toContain('/api/v1/carteira/evolucao?periodo=30D&moeda=USD')
    })
  })

  it('a tabela lista os ativos do maior para o menor, com "sem cotação" no lugar de zero', async () => {
    simularCarteira()
    await abrirVisaoGeral()

    const tabela = screen.getByRole('table')
    const linhas = within(tabela).getAllByRole('row').slice(1)
    expect(linhas.map((linha) => within(linha).getByRole('rowheader').textContent)).toEqual([
      'BTC',
      'ETH',
      'USDT',
      'LINK',
    ])

    const [btc, eth, , link] = linhas
    if (!btc || !eth || !link) throw new Error('linhas faltando')
    expect(btc).toHaveTextContent('0,0412')
    expect(btc).toHaveTextContent('R$ 330.750,00')
    expect(btc).toHaveTextContent('R$ 369.468,00')
    expect(btc).toHaveTextContent('cotação anterior')
    expect(btc).toHaveTextContent('+2,31%')
    expect(btc).toHaveTextContent('R$ 15.222,08')
    expect(btc).toHaveTextContent('+R$ 1.595,18')
    expect(btc).toHaveTextContent('+11,70%')
    expect(btc).toHaveTextContent('45,64%')
    expect(eth).toHaveTextContent('−1,42%')
    expect(eth).toHaveTextContent('−R$ 619,65')
    expect(eth).toHaveTextContent('41,08%')

    // o preço médio aparece; o que depende da cotação, não
    expect(link).toHaveTextContent('R$ 74,52')
    expect(link).toHaveTextContent('sem cotação')
    expect(link).not.toHaveTextContent('R$ 0,00')
    expect(link).not.toHaveTextContent('%')
  })

  it('avisa das cotações parciais e do horário delas', async () => {
    simularCarteira()
    await abrirVisaoGeral()

    const aviso = screen.getByRole('region', { name: 'Cotações parciais' })
    expect(aviso).toHaveTextContent('Sem cotação agora: LINK. Esse ativo fica fora do patrimônio')
    expect(aviso).toHaveTextContent('Com a última cotação guardada: BTC. Os valores usam cotações de até as 14:20.')
    expect(screen.getByText(/Cotações de 14:20\. Com a página aberta/)).toBeInTheDocument()
  })

  it('sem cotações parciais, não mostra o aviso', async () => {
    simularCarteira({
      '/api/v1/carteira/resumo': () =>
        respostaJson({
          ...RESUMO,
          ativos: RESUMO.ativos?.filter((ativo) => ativo.ticker !== 'LINK'),
          ativosSemCotacao: [],
          cotacoesParciais: false,
        }),
    })
    await abrirVisaoGeral()

    expect(screen.queryByRole('region', { name: 'Cotações parciais' })).not.toBeInTheDocument()
  })

  it('o gráfico de evolução começa em 30 dias, troca de período e descreve a série', async () => {
    const fetchFalso = simularCarteira()
    const { usuario } = await abrirVisaoGeral()

    const grafico = await screen.findByRole('img', { name: /^Evolução do patrimônio/ })
    expect(grafico).toHaveAccessibleName(
      comEspacoFixo(
        'Evolução do patrimônio nos últimos 30 dias: de R$ 30.000,00 a R$ 33.351,23 agora; ' +
          'mínimo de R$ 30.000,00 e máximo de R$ 33.351,23.',
      ),
    )
    expect(grafico).toHaveAttribute('data-pontos', '3')
    expect(chamadas(fetchFalso)).toContain('/api/v1/carteira/evolucao?periodo=30D&moeda=BRL')
    expect(screen.getByText(/Há pontos estimados/)).toBeInTheDocument()
    expect(screen.getByText('Em reais, cada ponto usa a PTAX de venda do dia dele.')).toBeInTheDocument()

    const periodos = screen.getByRole('group', { name: 'Período' })
    expect(within(periodos).getByRole('button', { name: '30D' })).toHaveAttribute('aria-pressed', 'true')
    await usuario.click(within(periodos).getByRole('button', { name: '7D' }))

    expect(within(periodos).getByRole('button', { name: '7D' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => {
      expect(chamadas(fetchFalso)).toContain('/api/v1/carteira/evolucao?periodo=7D&moeda=BRL')
    })
  })

  it('os dados do gráfico de evolução também ficam numa tabela', async () => {
    simularCarteira()
    const { usuario } = await abrirVisaoGeral()
    await screen.findByRole('img', { name: /^Evolução do patrimônio/ })

    await usuario.click(screen.getByText('Ver os dados do gráfico'))
    const tabela = await screen.findByRole('table', { name: /Evolução do patrimônio: valor e custo/ })
    const linhas = within(tabela).getAllByRole('row').slice(1)
    // os pontos diários valem no fim do dia UTC: 21h do dia anterior em Brasília
    expect(linhas[0]).toHaveTextContent('01/12/2026R$ 30.000,00R$ 40.000,00')
    expect(linhas[1]).toHaveTextContent('02/12/2026R$ 31.000,00R$ 40.000,00Estimado')
    expect(linhas[2]).toHaveTextContent('AgoraR$ 33.351,23R$ 42.994,80')
  })

  it('um erro no gráfico de evolução não derruba o resto da tela', async () => {
    simularCarteira({
      '/api/v1/carteira/evolucao': () =>
        respostaJson({ status: 503, detail: 'Sem PTAX para converter a série.' }, 503, { 'X-Request-Id': 'abc' }),
    })
    await abrirVisaoGeral()

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Não foi possível carregar o gráfico')
    expect(alerta).toHaveTextContent('Sem PTAX para converter a série.')
    expect(screen.getByText('R$ 33.351,23')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('mostra as velas diárias das duas maiores posições com par na Binance', async () => {
    const fetchFalso = simularCarteira()
    await abrirVisaoGeral()

    const btc = await screen.findByRole('region', { name: 'BTC/USDT' })
    expect(screen.getByRole('region', { name: 'ETH/USDT' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'USDT/USDT' })).not.toBeInTheDocument()
    expect(within(btc).getByText('R$ 369.468,00')).toBeInTheDocument()
    expect(within(btc).getByText('+2,31%')).toBeInTheDocument()

    expect(
      await within(btc).findByRole('img', {
        name: comEspacoFixo(
          'Velas diárias de BTC/USDT nos últimos 2 dias, em dólar: mínima de US$ 66.000,00, ' +
            'máxima de US$ 70.000,00, último fechamento de US$ 68.420,00.',
        ),
      }),
    ).toHaveAttribute('data-velas', '2')
    expect(chamadas(fetchFalso)).toContain('/api/v1/ativos/BTC/velas?intervalo=1d&limite=40')
    expect(chamadas(fetchFalso).some((url) => url.includes('/USDT/velas'))).toBe(false)
  })

  it('velas indisponíveis ficam só no card delas, com tentar de novo', async () => {
    let falhar = true
    simularCarteira({
      '/api/v1/ativos/ETH/velas': () =>
        falhar
          ? respostaJson({ status: 503, detail: 'Binance indisponível.' }, 503)
          : respostaJson(velasDe('ETH')),
    })
    const { usuario } = await abrirVisaoGeral()

    const eth = await screen.findByRole('region', { name: 'ETH/USDT' })
    expect(await within(eth).findByRole('alert')).toHaveTextContent('Velas indisponíveis. Binance indisponível.')

    falhar = false
    await usuario.click(within(eth).getByRole('button', { name: 'Tentar de novo' }))
    expect(await within(eth).findByRole('img', { name: /^Velas diárias de ETH\/USDT/ })).toBeInTheDocument()
  })

  it('avisa quando as velas vêm de uma consulta anterior', async () => {
    simularCarteira({
      '/api/v1/ativos/BTC/velas': () => respostaJson({ ...velasDe('BTC'), desatualizadas: true }),
    })
    await abrirVisaoGeral()

    const btc = await screen.findByRole('region', { name: 'BTC/USDT' })
    expect(await within(btc).findByText('Binance indisponível: velas da consulta das 14:00.')).toBeInTheDocument()
  })

  it('o atalho leva às simulações', async () => {
    simularCarteira()
    await abrirVisaoGeral()

    expect(screen.getByRole('link', { name: /E se o BTC chegar a quanto\?/ })).toHaveAttribute('href', '/simulacoes')
    expect(screen.getByRole('link', { name: /Ver detalhes/ })).toHaveAttribute('href', '/ativos')
  })

  it('o ticker de cada ativo abre a tela dele', async () => {
    simularCarteira()
    await abrirVisaoGeral()

    const tabela = screen.getByRole('table')
    expect(within(tabela).getByRole('link', { name: 'BTC' })).toHaveAttribute('href', '/ativos/BTC')
    const lista = screen.getByRole('list', { name: 'Seus ativos' })
    expect(within(lista).getByRole('link', { name: 'LINK' })).toHaveAttribute('href', '/ativos/LINK')
  })

  it('sem a PTAX, em reais, mostra traços em vez de valores convertidos', async () => {
    simularCarteira({
      '/api/v1/cambio/usd-brl': () => respostaJson({ status: 503, detail: 'Sem boletim da PTAX.' }, 503),
    })
    await abrirVisaoGeral()

    expect(screen.getAllByText('valor em reais indisponível: falta a cotação do dólar').length).toBeGreaterThan(0)
    expect(screen.queryByText(/R\$ \d/)).not.toBeInTheDocument()
  })

  it('carteira sem transações: convida a registrar a primeira, sem buscar gráficos', async () => {
    const fetchFalso = simularApi()
    renderizarApp({ caminho: '/' })

    expect(await screen.findByRole('heading', { name: 'A sua carteira está vazia' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar a primeira transação' })).toHaveAttribute(
      'href',
      '/transacoes/nova',
    )
    expect(chamadas(fetchFalso).some((url) => url.includes('/evolucao') || url.includes('/velas'))).toBe(false)
  })

  it('tudo vendido: mostra o PNL histórico e a evolução, sem posições abertas', async () => {
    simularCarteira({
      '/api/v1/carteira/resumo': () =>
        respostaJson({
          ...RESUMO_VAZIO,
          encerrados: [{ ticker: 'BTC', pnlRealizado: '100' }],
          pnlRealizado: '100',
          pnlTotal: '100',
        }),
    })
    await abrirVisaoGeral()

    expect(metrica('PNL total (histórico)')).toHaveTextContent('+R$ 540,00')
    expect(screen.getByText('Nenhuma posição aberta: todos os ativos já foram vendidos.')).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /^Evolução do patrimônio/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /\/USDT$/ })).not.toBeInTheDocument()
  })

  it('sem o resumo, mostra o erro e deixa tentar de novo', async () => {
    let falhar = true
    simularCarteira({
      '/api/v1/carteira/resumo': () =>
        falhar
          ? respostaJson({ status: 500, detail: 'Erro interno.' }, 500, { 'X-Request-Id': 'req-42' })
          : respostaJson(RESUMO),
    })
    const { usuario } = renderizarApp({ caminho: '/' })

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Não foi possível carregar a carteira')
    expect(alerta).toHaveTextContent('req-42')

    falhar = false
    await usuario.click(within(alerta).getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('R$ 33.351,23')).toBeInTheDocument()
  })

  it('refaz o resumo a cada minuto e, se a atualização falhar, mantém os valores com um aviso', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    let falhar = false
    const fetchFalso = simularCarteira({
      '/api/v1/carteira/resumo': () =>
        falhar ? respostaJson({ status: 503, detail: 'Cotações indisponíveis.' }, 503) : respostaJson(RESUMO),
    })
    await abrirVisaoGeral()
    const buscasDoResumo = () => chamadas(fetchFalso).filter((url) => url === '/api/v1/carteira/resumo').length
    expect(buscasDoResumo()).toBe(1)

    falhar = true
    await vi.advanceTimersByTimeAsync(60_000)

    await waitFor(() => {
      expect(buscasDoResumo()).toBe(2)
    })
    const aviso = await screen.findByRole('region', { name: 'Não foi possível atualizar' })
    expect(aviso).toHaveTextContent('Cotações indisponíveis.')
    expect(screen.getByText('R$ 33.351,23')).toBeInTheDocument()
  })
})
