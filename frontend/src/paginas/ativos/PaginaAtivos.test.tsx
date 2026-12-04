import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { DetalheDoAtivo, ResumoDaCarteira, TransacaoDoUsuario, VelasDoAtivo } from '../../api/gerado/modelos'
import type { DetalhesDoGrafico } from '../../graficos/GraficoDeVelas'
import { RESUMO_VAZIO, renderizarApp, respostaJson, simularApi } from '../../testes/renderizar'

// O jsdom não tem canvas: o gráfico vira um elemento com a mesma descrição
// (role="img"), a quantidade de velas e o preço médio da linha tracejada. O
// componente real tem o próprio teste (graficos.test.tsx)
vi.mock('../../graficos/GraficoDeVelas', () => ({
  GraficoDeVelas: ({
    descricao,
    velas,
    detalhes,
  }: {
    descricao: string
    velas: readonly unknown[]
    detalhes?: DetalhesDoGrafico
  }) => (
    <div
      role="img"
      aria-label={descricao}
      data-velas={velas.length}
      data-preco-medio={detalhes?.precoMedio ?? 'nenhum'}
    />
  ),
}))

// Valores em USDT; a PTAX de venda do CAMBIO_PADRAO é 5,40 e a tela abre em reais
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
      ticker: 'BTC',
      saldo: '0.0412',
      precoMedio: '61250',
      custoTotal: '2523.5',
      precoAtual: '68420',
      valorAtual: '2818.904',
      pnlNaoRealizado: '295.404',
      pnlPercentual: '11.706',
      pnlRealizado: '84.1',
      pnlTotal: '379.504',
      variacao24hPercentual: '2.31',
      cotacaoDisponivel: true,
      cotacaoDesatualizada: false,
      cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
    },
  ],
  ativosSemCotacao: ['LINK'],
  cotacoesAtualizadasEm: '2026-12-03T17:32:10Z',
  cotacoesParciais: true,
  encerrados: [{ ticker: 'SOL', pnlRealizado: '-12.5' }],
  moeda: 'USDT',
  valorTotal: '5356.154',
  variacao24hValor: '27.9',
  variacao24hPercentual: '0.45',
  pnlNaoRealizado: '180.654',
  pnlRealizado: '71.6',
  pnlTotal: '252.254',
}

// 12 transações, da mais nova para a mais antiga, como a API manda
function transacoesDeBtc(): TransacaoDoUsuario[] {
  const primeira: TransacaoDoUsuario = {
    id: 12,
    ticker: 'BTC',
    tipo: 'COMPRA',
    data: '2026-02-24T17:30:00Z',
    quantidade: '0.012',
    precoUnitario: '63880',
    valorTotal: '766.56',
    taxa: '0.5',
    origem: 'MANUAL',
    corretora: 'Binance',
  }
  const resto = Array.from({ length: 11 }, (_, indice): TransacaoDoUsuario => ({
    id: 11 - indice,
    ticker: 'BTC',
    tipo: indice === 0 ? 'VENDA' : 'COMPRA',
    data: `2025-${String(12 - indice).padStart(2, '0')}-10T12:00:00Z`,
    quantidade: '0.001',
    precoUnitario: '60000',
    valorTotal: '60',
    taxa: '0',
    origem: 'IMPORTACAO_CSV',
    corretora: null,
  }))
  return [primeira, ...resto]
}

const DETALHE_BTC: DetalheDoAtivo = {
  ticker: 'BTC',
  moeda: 'USDT',
  saldo: '0.0412',
  custoTotal: '2523.5',
  precoMedio: '61250',
  totalComprado: '2880',
  pnlRealizado: '84.1',
  precoAtual: '68420',
  valorAtual: '2818.904',
  pnlNaoRealizado: '295.404',
  pnlPercentual: '11.706',
  pnlTotal: '379.504',
  variacao24hPercentual: '2.31',
  cotacaoDisponivel: true,
  cotacaoDesatualizada: false,
  cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
  quantidadeDeTransacoes: 12,
  primeiraCompraEm: '2025-03-14T13:00:00Z',
  transacoes: transacoesDeBtc(),
}

const DETALHE_ETH: DetalheDoAtivo = {
  ...DETALHE_BTC,
  ticker: 'ETH',
  saldo: '0.85',
  custoTotal: '2652',
  precoMedio: '3120',
  precoAtual: '2985',
  valorAtual: '2537.25',
  pnlNaoRealizado: '-114.75',
  pnlPercentual: '-4.33',
  pnlRealizado: '0',
  variacao24hPercentual: '-1.42',
  quantidadeDeTransacoes: 1,
  transacoes: [{ ...transacoesDeBtc()[0], id: 30, ticker: 'ETH' }],
}

function velasDe(ticker: string, intervalo: VelasDoAtivo['intervalo'] = '1d'): VelasDoAtivo {
  return {
    ticker,
    intervalo,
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
    '/api/v1/ativos/BTC': () => respostaJson(DETALHE_BTC),
    '/api/v1/ativos/BTC/velas': () => respostaJson(velasDe('BTC')),
    '/api/v1/ativos/ETH': () => respostaJson(DETALHE_ETH),
    '/api/v1/ativos/ETH/velas': () => respostaJson(velasDe('ETH')),
    ...extras,
  })
}

// os endereços chamados, com a query
function chamadas(fetchFalso: ReturnType<typeof simularApi>): string[] {
  return fetchFalso.mock.calls.map(([entrada]) =>
    typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url,
  )
}

// O nome acessível e o textContent não juntam espaços como o getByText: o
// símbolo da moeda vem separado do número por um espaço sem quebra
function comEspacoFixo(texto: string): string {
  return texto.replace(/(R\$|US\$) /g, '$1\u00a0')
}

function semEspacoFixo(texto: string): string {
  return texto.replace(/\u00a0/g, ' ')
}

function metrica(nome: string): HTMLElement {
  const rotulo = screen.getByText(nome, { selector: 'dt' })
  const valor = rotulo.nextElementSibling
  if (!(valor instanceof HTMLElement)) throw new Error(`sem valor para ${nome}`)
  return valor
}

// o card do ativo: o ticker, a cotação, as ações e o gráfico
function cardDoAtivo(ticker: string): HTMLElement {
  return screen.getByRole('region', { name: new RegExp(`^${ticker}`) })
}

function listaDeAtivos(): HTMLElement {
  return screen.getByRole('navigation', { name: /ativos?$/ })
}

async function abrir(caminho: string, ticker: string) {
  const app = renderizarApp({ caminho })
  await screen.findByRole('heading', { level: 2, name: new RegExp(`^${ticker}`) })
  return app
}

describe('Ativos', () => {
  it('/ativos abre a maior posição, com a lista por valor e os encerrados no fim', async () => {
    const fetchFalso = simularCarteira()
    await abrir('/ativos', 'BTC')

    const lista = listaDeAtivos()
    expect(within(lista).getByRole('heading', { name: '3 ativos' })).toBeInTheDocument()
    const [abertos, encerrados] = within(lista).getAllByRole('list')
    if (!abertos || !encerrados) throw new Error('sem as duas listas')
    expect(within(abertos).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/ativos/BTC',
      '/ativos/ETH',
      '/ativos/LINK',
    ])
    // a fatia da carteira, e "sem cotação" no lugar de uma fatia inventada
    expect(within(abertos).getByRole('link', { name: /^BTC/ })).toHaveTextContent('52,63% da carteira')
    expect(within(abertos).getByRole('link', { name: /^LINK/ })).toHaveTextContent('sem cotação')
    expect(within(encerrados).getByRole('link', { name: /^SOL/ })).toHaveTextContent('vendido por inteiro')
    expect(within(encerrados).getByRole('link', { name: /^SOL/ })).toHaveTextContent('−R$ 67,50')

    // o padrão de /ativos aparece selecionado, mas não é a "página atual"
    const btc = within(abertos).getByRole('link', { name: /^BTC/ })
    expect(btc).toHaveAttribute('data-selecionado', 'sim')
    expect(btc).not.toHaveAttribute('aria-current')

    expect(document.title).toBe('BTC · Ativos · CriptoVision')
    expect(await screen.findByText('R$ 369.468,00')).toBeInTheDocument()
    await waitFor(() => {
      expect(chamadas(fetchFalso)).toContain('/api/v1/ativos/BTC/velas?intervalo=1d&limite=90')
    })
  })

  it('mostra as velas com a linha do preço médio e as métricas na moeda escolhida', async () => {
    simularCarteira()
    await abrir('/ativos/BTC', 'BTC')

    const grafico = await screen.findByRole('img', { name: /^Velas diárias de BTC\/USDT/ })
    expect(grafico).toHaveAttribute('data-velas', '2')
    expect(grafico).toHaveAttribute('data-preco-medio', '61250')
    expect(grafico).toHaveAccessibleName(
      comEspacoFixo(
        'Velas diárias de BTC/USDT, as últimas 2, em dólar: mínima de US$ 66.000,00, máxima de US$ 70.000,00, ' +
          'último fechamento de US$ 68.420,00. Seu preço médio: US$ 61.250,00.',
      ),
    )

    expect(within(cardDoAtivo('BTC')).getByText('+2,31%')).toBeInTheDocument()
    expect(metrica('Quantidade')).toHaveTextContent('0,0412 BTC')
    expect(metrica('Preço médio')).toHaveTextContent('R$ 330.750,00')
    expect(metrica('Total investido')).toHaveTextContent('R$ 13.626,90')
    expect(metrica('Valor atual')).toHaveTextContent('R$ 15.222,08')
    expect(metrica('PNL não realizado')).toHaveTextContent('+R$ 1.595,18 (+11,71%)')
    expect(metrica('PNL realizado')).toHaveTextContent('+R$ 454,14')
    expect(metrica('Transações')).toHaveTextContent('12')
    expect(metrica('Primeira compra')).toHaveTextContent('14/03/2025')
  })

  it('lista as transações do ativo em dólar, as 10 mais novas primeiro', async () => {
    simularCarteira()
    const { usuario } = await abrir('/ativos/BTC', 'BTC')

    const tabela = screen.getByRole('table')
    const linhas = within(tabela).getAllByRole('row').slice(1)
    expect(linhas).toHaveLength(10)
    const primeira = linhas[0]
    if (!primeira) throw new Error('sem transações')
    // a data no fuso de quem vê (os testes rodam no de São Paulo)
    expect(within(primeira).getByRole('rowheader')).toHaveTextContent('24/02/2026 14:30')
    expect(within(primeira).getAllByRole('cell').map((celula) => semEspacoFixo(celula.textContent))).toEqual([
      'Compra',
      '0,012',
      'US$ 63.880,00',
      'US$ 0,50',
      'US$ 766,56',
      'Manual',
      'Binance',
    ])

    await usuario.click(screen.getByRole('button', { name: 'Mostrar todas as 12 transações' }))
    expect(within(tabela).getAllByRole('row').slice(1)).toHaveLength(12)
    expect(screen.queryByRole('button', { name: /Mostrar todas/ })).not.toBeInTheDocument()
  })

  it('/ativos/ETH marca o ativo como página atual, e as ações levam o ativo', async () => {
    simularCarteira()
    await abrir('/ativos/ETH', 'ETH')

    expect(within(listaDeAtivos()).getByRole('link', { name: /^ETH/ })).toHaveAttribute('aria-current', 'page')
    const card = cardDoAtivo('ETH')
    expect(within(card).getByRole('link', { name: 'Simular' })).toHaveAttribute('href', '/simulacoes?ativo=ETH')
    expect(within(card).getByRole('link', { name: 'Comprar / vender' })).toHaveAttribute(
      'href',
      '/transacoes/nova?ativo=ETH',
    )
    expect(screen.getByRole('link', { name: /Ver em Transações/ })).toHaveAttribute('href', '/transacoes?ativo=ETH')
    expect(screen.getByRole('link', { name: /Todos os ativos/ })).toHaveAttribute('href', '/ativos')
    expect(metrica('PNL não realizado')).toHaveTextContent('−R$ 619,65 (−4,33%)')
  })

  it('o intervalo troca as velas, fica na URL e acompanha a troca de ativo', async () => {
    const fetchFalso = simularCarteira({
      '/api/v1/ativos/BTC/velas': () => respostaJson(velasDe('BTC', '4h')),
    })
    const { usuario, roteador } = await abrir('/ativos/BTC', 'BTC')

    const intervalos = screen.getByRole('group', { name: 'Intervalo das velas' })
    expect(within(intervalos).getAllByRole('button').map((botao) => botao.textContent)).toEqual([
      '15m',
      '1h',
      '4h',
      '1D',
      '1S',
      '1M',
    ])
    expect(within(intervalos).getByRole('button', { name: '1D' })).toHaveAttribute('aria-pressed', 'true')

    await usuario.click(within(intervalos).getByRole('button', { name: '4h' }))
    expect(roteador.state.location.search).toBe('?intervalo=4h')
    await waitFor(() => {
      expect(chamadas(fetchFalso)).toContain('/api/v1/ativos/BTC/velas?intervalo=4h&limite=90')
    })
    expect(await screen.findByRole('img', { name: /^Velas de 4 horas de BTC\/USDT/ })).toBeInTheDocument()
    // velas de horas: o início de cada uma no fuso de quem vê
    expect(screen.getByText('Horários no fuso do seu aparelho.', { exact: false })).toBeInTheDocument()

    await usuario.click(within(listaDeAtivos()).getByRole('link', { name: /^ETH/ }))
    expect(roteador.state.location.pathname).toBe('/ativos/ETH')
    expect(roteador.state.location.search).toBe('?intervalo=4h')
    await waitFor(() => {
      expect(chamadas(fetchFalso)).toContain('/api/v1/ativos/ETH/velas?intervalo=4h&limite=90')
    })
  })

  it('um intervalo desconhecido na URL volta às velas diárias', async () => {
    const fetchFalso = simularCarteira()
    await abrir('/ativos/BTC?intervalo=3d', 'BTC')

    await waitFor(() => {
      expect(chamadas(fetchFalso)).toContain('/api/v1/ativos/BTC/velas?intervalo=1d&limite=90')
    })
  })

  it('um nome na URL vira o ticker que o backend devolve', async () => {
    simularCarteira({ '/api/v1/ativos/BITCOIN': () => respostaJson(DETALHE_BTC) })
    const { roteador } = renderizarApp({ caminho: '/ativos/bitcoin' })

    await waitFor(() => {
      expect(roteador.state.location.pathname).toBe('/ativos/BTC')
    })
    // o painel do BTC substitui o do BITCOIN: espera o novo estar na tela
    await waitFor(() => {
      expect(within(listaDeAtivos()).getByRole('link', { name: /^BTC/ })).toHaveAttribute('aria-current', 'page')
      expect(metrica('Quantidade')).toHaveTextContent('0,0412 BTC')
    })
  })

  it('um ativo sem transações convida a registrar a compra', async () => {
    simularCarteira({
      '/api/v1/ativos/DOGE': () =>
        respostaJson({ title: 'Ativo não encontrado', status: 404, detail: 'Nenhuma transação de DOGE.' }, 404),
    })
    renderizarApp({ caminho: '/ativos/DOGE' })

    expect(await screen.findByRole('heading', { name: 'DOGE não está na sua carteira' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar uma compra de DOGE' })).toHaveAttribute(
      'href',
      '/transacoes/nova?ativo=DOGE',
    )
  })

  it('um erro do detalhe mostra a mensagem e deixa tentar de novo', async () => {
    let falhas = 0
    simularCarteira({
      '/api/v1/ativos/BTC': () => {
        falhas += 1
        return falhas === 1
          ? respostaJson({ title: 'Erro', status: 500, detail: 'Falha ao montar o ativo.' }, 500)
          : respostaJson(DETALHE_BTC)
      },
    })
    const { usuario } = renderizarApp({ caminho: '/ativos/BTC' })

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Não foi possível carregar BTC')
    expect(alerta).toHaveTextContent('Falha ao montar o ativo.')
    await usuario.click(within(alerta).getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'BTC' })).toBeInTheDocument()
  })

  it('sem cotação, mostra o aviso e nunca zero', async () => {
    simularCarteira({
      '/api/v1/ativos/LINK': () =>
        respostaJson({
          ...DETALHE_BTC,
          ticker: 'LINK',
          saldo: '142.5',
          custoTotal: '1966.5',
          precoMedio: '13.8',
          pnlRealizado: '0',
          precoAtual: null,
          valorAtual: null,
          pnlNaoRealizado: null,
          pnlPercentual: null,
          pnlTotal: null,
          variacao24hPercentual: null,
          cotacaoDisponivel: false,
          cotacaoAtualizadaEm: null,
          transacoes: [],
        }),
      '/api/v1/ativos/LINK/velas': () => respostaJson(velasDe('LINK')),
    })
    await abrir('/ativos/LINK', 'LINK')

    expect(screen.getByText(/^Sem cotação agora/)).toBeInTheDocument()
    expect(metrica('Valor atual')).toHaveTextContent('sem cotação')
    expect(metrica('PNL não realizado')).toHaveTextContent('sem cotação')
    expect(metrica('Preço médio')).toHaveTextContent('R$ 74,52')
  })

  it('a cotação guardada aparece com o horário dela', async () => {
    simularCarteira({
      '/api/v1/ativos/BTC': () => respostaJson({ ...DETALHE_BTC, cotacaoDesatualizada: true }),
    })
    await abrir('/ativos/BTC', 'BTC')

    expect(
      screen.getByText('A cotação de agora falhou: vale a última guardada, das 14:32.'),
    ).toBeInTheDocument()
  })

  it('um ativo vendido por inteiro mostra o realizado, sem linha do preço médio nem Simular', async () => {
    simularCarteira({
      '/api/v1/ativos/SOL': () =>
        respostaJson({
          ...DETALHE_BTC,
          ticker: 'SOL',
          saldo: '0',
          custoTotal: '0',
          precoMedio: '0',
          pnlRealizado: '-12.5',
          precoAtual: '140',
          valorAtual: '0',
          pnlNaoRealizado: '0',
          pnlPercentual: '0',
          pnlTotal: '-12.5',
          quantidadeDeTransacoes: 2,
          transacoes: [],
        }),
      '/api/v1/ativos/SOL/velas': () => respostaJson(velasDe('SOL')),
    })
    await abrir('/ativos/SOL', 'SOL')

    expect(screen.getByRole('heading', { level: 2, name: /^SOL/ })).toHaveTextContent('vendido por inteiro')
    expect(within(cardDoAtivo('SOL')).queryByRole('link', { name: 'Simular' })).not.toBeInTheDocument()
    expect(within(cardDoAtivo('SOL')).getByRole('link', { name: 'Comprar / vender' })).toBeInTheDocument()
    expect(metrica('Preço médio')).toHaveTextContent('sem posição aberta')
    expect(metrica('PNL realizado')).toHaveTextContent('−R$ 67,50')
    expect(await screen.findByRole('img', { name: /^Velas diárias de SOL/ })).toHaveAttribute(
      'data-preco-medio',
      'nenhum',
    )
  })

  it('o USDT não tem gráfico nem Simular', async () => {
    const fetchFalso = simularCarteira({
      '/api/v1/ativos/USDT': () =>
        respostaJson({ ...DETALHE_BTC, ticker: 'USDT', saldo: '820', precoMedio: '1', precoAtual: '1', transacoes: [] }),
    })
    await abrir('/ativos/USDT', 'USDT')

    expect(screen.getByText(/O USDT é a moeda de referência da carteira/)).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Intervalo das velas' })).not.toBeInTheDocument()
    expect(within(cardDoAtivo('USDT')).queryByRole('link', { name: 'Simular' })).not.toBeInTheDocument()
    expect(chamadas(fetchFalso).some((url) => url.includes('/velas'))).toBe(false)
  })

  it('velas indisponíveis não escondem o resto do ativo', async () => {
    simularCarteira({
      '/api/v1/ativos/BTC/velas': () =>
        respostaJson({ title: 'Indisponível', status: 503, detail: 'A Binance não respondeu.' }, 503),
    })
    await abrir('/ativos/BTC', 'BTC')

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Velas indisponíveis. A Binance não respondeu.')
    expect(metrica('Quantidade')).toHaveTextContent('0,0412 BTC')
  })

  it('com a carteira vazia, convida a registrar a primeira transação', async () => {
    const fetchFalso = simularApi({ '/api/v1/carteira/resumo': () => respostaJson(RESUMO_VAZIO) })
    renderizarApp({ caminho: '/ativos' })

    expect(await screen.findByRole('heading', { name: 'Nenhum ativo ainda' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar a primeira transação' })).toHaveAttribute(
      'href',
      '/transacoes/nova',
    )
    expect(chamadas(fetchFalso).some((url) => url.startsWith('/api/v1/ativos'))).toBe(false)
  })
})
