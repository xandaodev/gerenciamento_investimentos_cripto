import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { CotacaoDoAtivo, DetalheDoAtivo, ResumoDaCarteira, VelasDoAtivo } from '../../api/gerado/modelos'
import { RESUMO_VAZIO, renderizarApp, respostaJson, simularApi, type Resposta } from '../../testes/renderizar'

// Depois de registrar, o app abre a tela do ativo, que tem um gráfico; o jsdom
// não tem canvas (o componente real tem o próprio teste)
vi.mock('../../graficos/GraficoDeVelas', () => ({
  GraficoDeVelas: ({ descricao }: { descricao: string }) => <div role="img" aria-label={descricao} />,
}))

const COTACAO_BTC: CotacaoDoAtivo = {
  ticker: 'BTC',
  preco: '68420',
  variacao24hPercentual: '2.31',
  moeda: 'USDT',
  atualizadaEm: '2026-12-03T17:32:10Z',
  desatualizada: false,
}

// Valores em USDT: 0,0412 BTC com custo de 2.523,50 (preço médio 61.250)
const DETALHE_BTC: DetalheDoAtivo = {
  ticker: 'BTC',
  moeda: 'USDT',
  saldo: '0.0412',
  custoTotal: '2523.5',
  precoMedio: '61250',
  precoAtual: '68420',
  valorAtual: '2818.904',
  pnlNaoRealizado: '295.404',
  pnlPercentual: '11.706',
  pnlRealizado: '0',
  pnlTotal: '295.404',
  variacao24hPercentual: '2.31',
  cotacaoDisponivel: true,
  cotacaoDesatualizada: false,
  cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
  quantidadeDeTransacoes: 1,
  primeiraCompraEm: '2026-11-20T13:00:00Z',
  totalComprado: '2523.5',
  transacoes: [
    {
      id: 7,
      tipo: 'COMPRA',
      ticker: 'BTC',
      quantidade: '0.0412',
      precoUnitario: '61250',
      taxa: '0',
      valorTotal: '2523.5',
      data: '2026-11-20T13:00:00Z',
      origem: 'MANUAL',
      corretora: null,
    },
  ],
}

const RESUMO: ResumoDaCarteira = {
  ...RESUMO_VAZIO,
  ativos: [
    {
      ticker: 'BTC',
      saldo: '0.0412',
      precoMedio: '61250',
      custoTotal: '2523.5',
      precoAtual: '68420',
      valorAtual: '2818.904',
      pnlNaoRealizado: '295.404',
      pnlPercentual: '11.706',
      pnlRealizado: '0',
      pnlTotal: '295.404',
      variacao24hPercentual: '2.31',
      cotacaoDisponivel: true,
      cotacaoDesatualizada: false,
      cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
    },
  ],
  valorTotal: '2818.904',
}

const VELAS: VelasDoAtivo = { ticker: 'BTC', moeda: 'USDT', intervalo: '1d', desatualizadas: false, velas: [] }

interface Cenario {
  readonly transacao?: Resposta
  readonly extras?: Record<string, Resposta>
}

function abrir(caminho = '/transacoes/nova?ativo=BTC', { transacao, extras = {} }: Cenario = {}) {
  const fetchFalso = simularApi({
    '/api/v1/carteira/resumo': () => respostaJson(RESUMO),
    '/api/v1/cotacoes/BTC': () => respostaJson(COTACAO_BTC),
    '/api/v1/ativos/BTC': () => respostaJson(DETALHE_BTC),
    '/api/v1/ativos/BTC/velas': () => respostaJson(VELAS),
    ...(transacao === undefined ? {} : { '/api/v1/transacoes': transacao }),
    ...extras,
  })
  return { ...renderizarApp({ caminho }), fetchFalso }
}

function corpoDoPost(fetchFalso: ReturnType<typeof simularApi>): unknown {
  const chamada = fetchFalso.mock.calls.find(([, opcoes]) => opcoes?.method === 'POST')
  const corpo = chamada?.[1]?.body
  return typeof corpo === 'string' ? JSON.parse(corpo) : undefined
}

async function dialogo() {
  return screen.findByRole('dialog', { name: 'Nova transação' })
}

describe('Nova transação', () => {
  it('abre como diálogo, com o ativo da URL, a cotação e o preço preenchido', async () => {
    abrir()
    const janela = await dialogo()
    expect(within(janela).getByLabelText('Ativo')).toHaveValue('BTC')
    expect(await within(janela).findByText('Cotação: US$ 68.420,00 · +2,31% em 24h')).toBeInTheDocument()
    expect(within(janela).getByLabelText('Preço unitário (US$)')).toHaveValue('68420')
    expect(within(janela).getByText(/Na carteira:/)).toHaveTextContent('Na carteira: 0,0412 BTC')
    expect(within(janela).getByRole('button', { name: 'Compra' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(janela).getByRole('button', { name: 'Registrar compra' })).toBeInTheDocument()
    expect(within(janela).getByText('Preencha a quantidade e o preço para ver a prévia.')).toBeInTheDocument()
  })

  it('registra uma compra com a prévia do novo preço médio e abre o ativo com a confirmação', async () => {
    const { usuario, fetchFalso, roteador } = abrir('/transacoes/nova?ativo=BTC', {
      transacao: () => respostaJson({ ...DETALHE_BTC.transacoes?.[0], id: 8 }, 201),
    })
    const janela = await dialogo()
    await within(janela).findByDisplayValue('68420')
    await usuario.type(within(janela).getByLabelText('Quantidade de BTC'), '0,0073')
    await usuario.type(within(janela).getByLabelText('Taxa (US$)'), '0,68')
    await usuario.type(within(janela).getByLabelText('Corretora'), ' Binance ')

    const previa = within(janela).getByRole('region', { name: 'Prévia' })
    expect(previa).toHaveTextContent('TotalUS$ 499,47')
    expect(previa).toHaveTextContent('Quantidade0,0073 BTC')
    expect(previa).toHaveTextContent('Custo, com a taxaUS$ 500,15')
    expect(previa).toHaveTextContent('Seu preço médio vai paraUS$ 62.343,22 (era US$ 61.250,00)')

    await usuario.click(within(janela).getByRole('button', { name: 'Registrar compra' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Compra de BTC registrada.')
    expect(roteador.state.location.pathname).toBe('/ativos/BTC')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(corpoDoPost(fetchFalso)).toEqual({
      tipo: 'COMPRA',
      ticker: 'BTC',
      quantidade: '0.0073',
      precoUnitario: '68420',
      taxa: '0.68',
      data: null,
      corretora: 'Binance',
    })
  })

  it('vende pelo valor total, com a quantidade que será gravada e o lucro realizado', async () => {
    const { usuario, fetchFalso } = abrir('/transacoes/nova?ativo=BTC', {
      transacao: () => respostaJson({ id: 9 }, 201),
    })
    const janela = await dialogo()
    await within(janela).findByDisplayValue('68420')
    await usuario.click(within(janela).getByRole('button', { name: 'Venda' }))
    await usuario.click(within(janela).getByRole('button', { name: 'Valor total' }))
    await usuario.type(within(janela).getByLabelText('Valor total (US$)'), '1000')

    const previa = within(janela).getByRole('region', { name: 'Prévia' })
    expect(previa).toHaveTextContent('Quantidade0,014615609470914937 BTC')
    expect(previa).toHaveTextContent('Lucro realizado nesta venda+US$ 104,79')
    expect(previa).toHaveTextContent('Fica na carteira0,026584390529085063 BTC')

    await usuario.click(within(janela).getByRole('button', { name: 'Registrar venda' }))
    await waitFor(() => {
      expect(corpoDoPost(fetchFalso)).toMatchObject({ tipo: 'VENDA', quantidade: '0.014615609470914937', taxa: '0' })
    })
  })

  it('vende tudo com um toque', async () => {
    const { usuario } = abrir()
    const janela = await dialogo()
    await within(janela).findByText(/Na carteira:/)
    await usuario.click(within(janela).getByRole('button', { name: 'Venda' }))
    await usuario.click(within(janela).getByRole('button', { name: 'Vender tudo' }))
    expect(within(janela).getByLabelText('Quantidade de BTC')).toHaveValue('0,0412')
    expect(within(janela).getByRole('region', { name: 'Prévia' })).toHaveTextContent('Fica na carteira0 BTC')
  })

  it('vende tudo, troca para o valor total e grava a mesma quantidade', async () => {
    const { usuario, fetchFalso } = abrir('/transacoes/nova?ativo=BTC', {
      transacao: () => respostaJson({ id: 11 }, 201),
    })
    const janela = await dialogo()
    await within(janela).findByText(/Na carteira:/)
    const preco = within(janela).getByLabelText('Preço unitário (US$)')
    await usuario.clear(preco)
    await usuario.type(preco, '68420,37')
    await usuario.click(within(janela).getByRole('button', { name: 'Venda' }))
    await usuario.click(within(janela).getByRole('button', { name: 'Vender tudo' }))
    await usuario.click(within(janela).getByRole('button', { name: 'Valor total' }))

    expect(within(janela).getByLabelText('Valor total (US$)')).toHaveValue('2818,919244')
    expect(within(janela).getByRole('region', { name: 'Prévia' })).toHaveTextContent('Quantidade0,0412 BTC')
    await usuario.click(within(janela).getByRole('button', { name: 'Registrar venda' }))
    await waitFor(() => {
      expect(corpoDoPost(fetchFalso)).toMatchObject({ quantidade: '0.0412', precoUnitario: '68420.37' })
    })
    expect(within(janela).queryByText(/Você tem só/)).not.toBeInTheDocument()
  })

  it('avisa, sem bloquear, um preço muito longe da cotação', async () => {
    const { usuario } = abrir()
    const janela = await dialogo()
    const preco = within(janela).getByLabelText('Preço unitário (US$)')
    await within(janela).findByDisplayValue('68420')
    await usuario.clear(preco)
    await usuario.type(preco, '68.420')
    expect(within(janela).getByText(/Bem longe da cotação de hoje \(US\$ 68\.420,00\)/)).toBeInTheDocument()
    expect(preco).not.toHaveAttribute('aria-invalid')
  })

  it('não troca o preço digitado para um nome que vira o ticker', async () => {
    const { usuario } = abrir('/transacoes/nova', {
      extras: {
        '/api/v1/cotacoes/BITCOIN': () => respostaJson(COTACAO_BTC),
        '/api/v1/ativos/BITCOIN': () => respostaJson(DETALHE_BTC),
      },
    })
    const janela = await dialogo()
    await usuario.type(within(janela).getByLabelText('Ativo'), 'bitcoin')
    await usuario.type(within(janela).getByLabelText('Preço unitário (US$)'), '60000')
    await waitFor(() => {
      expect(within(janela).getByLabelText('Ativo')).toHaveValue('BTC')
    })
    await within(janela).findByText(/Na carteira:/)
    expect(within(janela).getByLabelText('Preço unitário (US$)')).toHaveValue('60000')
  })

  it('não envia uma venda maior que o saldo de hoje', async () => {
    const { usuario, fetchFalso } = abrir()
    const janela = await dialogo()
    await within(janela).findByText(/Na carteira:/)
    await usuario.click(within(janela).getByRole('button', { name: 'Venda' }))
    await usuario.type(within(janela).getByLabelText('Quantidade de BTC'), '0,05')
    await usuario.click(within(janela).getByRole('button', { name: 'Registrar venda' }))

    expect(await within(janela).findByText('Você tem só 0,0412 BTC.')).toBeInTheDocument()
    expect(within(janela).getByLabelText('Quantidade de BTC')).toHaveAttribute('aria-invalid', 'true')
    expect(corpoDoPost(fetchFalso)).toBeUndefined()
  })

  it.each([
    [400, 'Saldo insuficiente para a venda! Você tentou vender 0.01, mas possui apenas 0 de BTC'],
    [409, 'A alteração deixaria o histórico inválido: uma venda posterior ficaria sem saldo.'],
  ])('mostra a mensagem do servidor num erro %i', async (status, mensagem) => {
    const { usuario } = abrir('/transacoes/nova?ativo=BTC', {
      transacao: () => respostaJson({ title: 'Erro', status, detail: mensagem }, status),
    })
    const janela = await dialogo()
    await within(janela).findByDisplayValue('68420')
    await usuario.type(within(janela).getByLabelText('Quantidade de BTC'), '0,01')
    await usuario.click(within(janela).getByRole('button', { name: 'Registrar compra' }))
    expect(await within(janela).findByRole('alert')).toHaveTextContent(mensagem)
    expect(screen.getByRole('dialog', { name: 'Nova transação' })).toBeInTheDocument()
  })

  it('mostra o erro de campo que o servidor devolve ao lado do campo', async () => {
    const { usuario } = abrir('/transacoes/nova?ativo=BTC', {
      transacao: () =>
        respostaJson(
          {
            title: 'Dados inválidos',
            status: 400,
            detail: 'Dados inválidos.',
            erros: [{ campo: 'data', mensagem: 'A data da transação não pode estar no futuro.' }],
          },
          400,
        ),
    })
    const janela = await dialogo()
    await within(janela).findByDisplayValue('68420')
    await usuario.type(within(janela).getByLabelText('Quantidade de BTC'), '0,01')
    await usuario.click(within(janela).getByRole('button', { name: 'Registrar compra' }))
    expect(await within(janela).findByText('A data da transação não pode estar no futuro.')).toBeInTheDocument()
    expect(within(janela).getByLabelText('Data e hora')).toHaveAttribute('aria-invalid', 'true')
  })

  it('manda a data com o fuso e avisa que o efeito de uma data antiga depende do histórico', async () => {
    const { usuario, fetchFalso } = abrir('/transacoes/nova?ativo=BTC', {
      transacao: () => respostaJson({ id: 10 }, 201),
    })
    const janela = await dialogo()
    await within(janela).findByText(/Na carteira:/)
    await usuario.type(within(janela).getByLabelText('Quantidade de BTC'), '0,01')
    fireEvent.change(within(janela).getByLabelText('Data e hora'), { target: { value: '2026-11-20T09:59' } })

    expect(within(janela).getByRole('region', { name: 'Prévia' })).toHaveTextContent(
      'A data é anterior à última transação de BTC (20/11/2026 10:00). O novo preço médio depende das operações seguintes',
    )
    await usuario.click(within(janela).getByRole('button', { name: 'Registrar compra' }))
    await waitFor(() => {
      expect(corpoDoPost(fetchFalso)).toMatchObject({ data: '2026-11-20T09:59:00-03:00' })
    })
  })

  it('busca a cotação do ativo digitado e avisa quando a Binance não o conhece', async () => {
    const { usuario } = abrir('/transacoes/nova', {
      extras: {
        '/api/v1/cotacoes/XYZ': () =>
          respostaJson({ title: 'Ticker inválido', status: 400, detail: 'O ticker XYZ não existe na Binance.' }, 400),
        '/api/v1/ativos/XYZ': () => respostaJson({ title: 'Não encontrado', status: 404 }, 404),
      },
    })
    const janela = await dialogo()
    await usuario.type(within(janela).getByLabelText('Ativo'), 'xyz')
    expect(await within(janela).findByText('O ticker XYZ não existe na Binance.')).toBeInTheDocument()
    expect(within(janela).getByLabelText('Ativo')).toHaveValue('XYZ')
  })

  it('troca um nome pelo ticker e começa sem posição num ativo novo', async () => {
    const { usuario } = abrir('/transacoes/nova', {
      extras: {
        '/api/v1/cotacoes/SOLANA': () => respostaJson({ ...COTACAO_BTC, ticker: 'SOL', preco: '142.5' }),
        '/api/v1/ativos/SOLANA': () => respostaJson({ title: 'Não encontrado', status: 404 }, 404),
        '/api/v1/cotacoes/SOL': () => respostaJson({ ...COTACAO_BTC, ticker: 'SOL', preco: '142.5' }),
        '/api/v1/ativos/SOL': () => respostaJson({ title: 'Não encontrado', status: 404 }, 404),
      },
    })
    const janela = await dialogo()
    await usuario.type(within(janela).getByLabelText('Ativo'), 'solana')
    await waitFor(() => {
      expect(within(janela).getByLabelText('Ativo')).toHaveValue('SOL')
    })
    expect(await within(janela).findByDisplayValue('142,5')).toBeInTheDocument()
    await usuario.type(within(janela).getByLabelText('Quantidade de SOL'), '2')
    await waitFor(() => {
      expect(within(janela).getByRole('region', { name: 'Prévia' })).toHaveTextContent(
        'Seu preço médio vai paraUS$ 142,50',
      )
    })
    expect(within(janela).queryByText(/Na carteira:/)).not.toBeInTheDocument()
  })

  it('não troca um preço que a pessoa digitou', async () => {
    const { usuario } = abrir()
    const janela = await dialogo()
    const preco = within(janela).getByLabelText('Preço unitário (US$)')
    await within(janela).findByDisplayValue('68420')
    await usuario.clear(preco)
    expect(preco).toHaveValue('')
    await usuario.type(preco, '60000')
    await usuario.click(within(janela).getByRole('button', { name: 'Venda' }))
    expect(preco).toHaveValue('60000')
  })

  it('fecha pelo X e, aberta direto pelo endereço, volta ao início', async () => {
    const { usuario, roteador } = abrir()
    const janela = await dialogo()
    await usuario.click(within(janela).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => {
      expect(roteador.state.location.pathname).toBe('/')
    })
  })

  it('volta para a tela de onde veio', async () => {
    const { usuario, roteador } = abrir('/ativos/BTC')
    await usuario.click(await screen.findByRole('link', { name: 'Comprar / vender' }))
    const janela = await dialogo()
    expect(roteador.state.location.search).toBe('?ativo=BTC')
    fireEvent(janela, new Event('cancel', { cancelable: true }))
    await waitFor(() => {
      expect(roteador.state.location.pathname).toBe('/ativos/BTC')
    })
  })
})
