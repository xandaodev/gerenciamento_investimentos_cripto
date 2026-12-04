import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type {
  CotacaoDoAtivo,
  DetalheDoAtivo,
  PaginaDeTransacoes,
  ResumoDaCarteira,
  TransacaoDoUsuario,
} from '../../api/gerado/modelos'
import { RESUMO_VAZIO, renderizarApp, respostaJson, simularApi, type Resposta } from '../../testes/renderizar'

// Valores em USDT. BTC: comprou 0,6 a 60.000 e vendeu 0,1 a 70.000; fica 0,5
const VENDA: TransacaoDoUsuario = {
  id: 12,
  tipo: 'VENDA',
  ticker: 'BTC',
  quantidade: '0.1',
  precoUnitario: '70000',
  taxa: '0',
  valorTotal: '7000',
  data: '2026-11-25T13:00:00Z',
  origem: 'MANUAL',
  corretora: 'Binance',
}

const COMPRA: TransacaoDoUsuario = {
  id: 7,
  tipo: 'COMPRA',
  ticker: 'BTC',
  quantidade: '0.6',
  precoUnitario: '60000',
  taxa: '1.5',
  valorTotal: '36000',
  data: '2026-11-20T13:00:00Z',
  origem: 'MANUAL',
  corretora: null,
}

const PAGINA: PaginaDeTransacoes = { itens: [VENDA, COMPRA], pagina: 0, tamanho: 20, totalItens: 2, totalPaginas: 1 }
const PAGINA_VAZIA: PaginaDeTransacoes = { itens: [], pagina: 0, tamanho: 20, totalItens: 0, totalPaginas: 0 }

const RESUMO: ResumoDaCarteira = {
  ...RESUMO_VAZIO,
  ativos: [{ ticker: 'BTC', saldo: '0.5', custoTotal: '30000.125' }],
  encerrados: [{ ticker: 'ADA' }],
}

const COTACAO_BTC: CotacaoDoAtivo = {
  ticker: 'BTC',
  preco: '68420',
  variacao24hPercentual: '2.31',
  moeda: 'USDT',
  atualizadaEm: '2026-12-03T17:32:10Z',
  desatualizada: false,
}

const DETALHE_BTC: DetalheDoAtivo = {
  ticker: 'BTC',
  moeda: 'USDT',
  saldo: '0.5',
  custoTotal: '30000.125',
  transacoes: [VENDA, COMPRA],
}

interface Cenario {
  readonly lista?: Resposta
  readonly transacao12?: Resposta
  readonly extras?: Record<string, Resposta>
}

function abrir(caminho = '/transacoes', { lista, transacao12, extras = {} }: Cenario = {}) {
  const fetchFalso = simularApi({
    '/api/v1/carteira/resumo': () => respostaJson(RESUMO),
    '/api/v1/transacoes': lista ?? (() => respostaJson(PAGINA)),
    '/api/v1/transacoes/12': transacao12 ?? (() => respostaJson(VENDA)),
    '/api/v1/cotacoes/BTC': () => respostaJson(COTACAO_BTC),
    '/api/v1/ativos/BTC': () => respostaJson(DETALHE_BTC),
    ...extras,
  })
  return { ...renderizarApp({ caminho }), fetchFalso }
}

type FetchFalso = ReturnType<typeof simularApi>

function urlDa(entrada: RequestInfo | URL): URL {
  const texto = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
  return new URL(texto, 'http://localhost')
}

// Os parâmetros de cada GET /api/v1/transacoes, na ordem das chamadas
function consultasDaLista(fetchFalso: FetchFalso): URLSearchParams[] {
  return fetchFalso.mock.calls.flatMap(([entrada, opcoes]) => {
    const url = urlDa(entrada)
    const ehGet = opcoes?.method === undefined || opcoes.method === 'GET'
    return url.pathname === '/api/v1/transacoes' && ehGet ? [url.searchParams] : []
  })
}

function ultimaConsulta(fetchFalso: FetchFalso): Record<string, string> {
  const consultas = consultasDaLista(fetchFalso)
  return Object.fromEntries(consultas[consultas.length - 1] ?? [])
}

function chamada(fetchFalso: FetchFalso, metodo: string) {
  const encontrada = fetchFalso.mock.calls.find(([, opcoes]) => opcoes?.method === metodo)
  if (encontrada === undefined) return undefined
  const [entrada, opcoes] = encontrada
  const corpo = opcoes?.body
  return {
    caminho: urlDa(entrada).pathname,
    corpo: typeof corpo === 'string' ? (JSON.parse(corpo) as unknown) : undefined,
  }
}

async function tabela() {
  return screen.findByRole('table')
}

// a linha n da tabela (0 é o cabeçalho)
async function linha(n: number): Promise<HTMLElement> {
  const encontrada = within(await tabela()).getAllByRole('row')[n]
  if (!encontrada) throw new Error(`sem a linha ${String(n)}`)
  return encontrada
}

describe('Transações', () => {
  it('lista o histórico em dólar, com o total e o link para cada ativo', async () => {
    const { fetchFalso } = abrir()
    expect(within(await tabela()).getAllByRole('row')).toHaveLength(3)
    const venda = await linha(1)
    expect(venda).toHaveTextContent('25/11/2026 10:00BTCVenda0,1US$ 70.000,00US$ 0,00US$ 7.000,00ManualBinance')
    expect(await linha(2)).toHaveTextContent('20/11/2026 10:00BTCCompra0,6US$ 60.000,00US$ 1,50US$ 36.000,00Manual—')
    expect(within(venda).getByRole('link', { name: 'BTC' })).toHaveAttribute('href', '/ativos/BTC')
    expect(screen.getByText('2 transações')).toBeInTheDocument()
    expect(ultimaConsulta(fetchFalso)).toEqual({ pagina: '0', tamanho: '20' })
    expect(screen.queryByRole('navigation', { name: 'Páginas' })).not.toBeInTheDocument()
    expect(document.title).toBe('Transações · CriptoVision')
  })

  it('chega filtrada pelo ativo do "Ver em Transações" e filtra por tipo', async () => {
    const { usuario, fetchFalso, roteador } = abrir('/transacoes?ativo=BTC')
    await tabela()
    expect(ultimaConsulta(fetchFalso)).toEqual({ ticker: 'BTC', pagina: '0', tamanho: '20' })
    const ativo = screen.getByLabelText('Ativo')
    await waitFor(() => {
      expect(ativo).toHaveValue('BTC')
    })
    expect(within(ativo).getAllByRole('option').map((opcao) => opcao.textContent)).toEqual([
      'Todos os ativos',
      'ADA',
      'BTC',
    ])

    await usuario.click(screen.getByRole('button', { name: 'Vendas' }))
    await waitFor(() => {
      expect(ultimaConsulta(fetchFalso)).toEqual({ ticker: 'BTC', tipo: 'VENDA', pagina: '0', tamanho: '20' })
    })
    expect(roteador.state.location.search).toBe('?ativo=BTC&tipo=VENDA')

    await usuario.selectOptions(ativo, '')
    await waitFor(() => {
      expect(roteador.state.location.search).toBe('?tipo=VENDA')
    })
  })

  it('filtra pelo período, com os dois dias inteiros no fuso do navegador', async () => {
    const { fetchFalso, roteador } = abrir()
    await tabela()
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-01' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-30' } })
    await waitFor(() => {
      expect(ultimaConsulta(fetchFalso)).toEqual({
        de: '2026-11-01T00:00:00-03:00',
        ate: '2026-12-01T00:00:00-03:00',
        pagina: '0',
        tamanho: '20',
      })
    })
    expect(roteador.state.location.search).toBe('?de=2026-11-01&ate=2026-11-30')
  })

  it('não perde um filtro mudado logo antes de outro, sem render entre os dois', async () => {
    const { roteador } = abrir()
    await tabela()
    // no navegador, a navegação não é imediata: o "Até" pode mudar antes de a
    // URL do "De" chegar ao render. Num act só, as duas mudanças saem do mesmo
    // render
    act(() => {
      fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-01' } })
      fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-30' } })
    })
    await waitFor(() => {
      expect(roteador.state.location.search).toBe('?de=2026-11-01&ate=2026-11-30')
    })
  })

  it('não busca um período ao contrário e avisa no campo', async () => {
    const { fetchFalso } = abrir('/transacoes?de=2026-11-30')
    await tabela()
    const antes = consultasDaLista(fetchFalso).length
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-11-01' } })
    expect(await screen.findByText('O início do período é depois do fim.')).toBeInTheDocument()
    expect(screen.getByLabelText('Até')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(consultasDaLista(fetchFalso)).toHaveLength(antes)
  })

  it('pagina, com a página na URL', async () => {
    const { usuario, fetchFalso, roteador } = abrir('/transacoes?tipo=COMPRA', {
      lista: () => respostaJson({ ...PAGINA, totalItens: 45, totalPaginas: 3 }),
    })
    await tabela()
    const paginas = screen.getByRole('navigation', { name: 'Páginas' })
    expect(paginas).toHaveTextContent('Página 1 de 3')
    expect(within(paginas).getByRole('button', { name: /Anterior/ })).toBeDisabled()
    await usuario.click(within(paginas).getByRole('button', { name: /Próxima/ }))
    await waitFor(() => {
      expect(ultimaConsulta(fetchFalso)).toEqual({ tipo: 'COMPRA', pagina: '1', tamanho: '20' })
    })
    expect(roteador.state.location.search).toBe('?tipo=COMPRA&pagina=2')
    expect(screen.getByRole('navigation', { name: 'Páginas' })).toHaveTextContent('Página 2 de 3')
  })

  it('de uma página além da última, vai para a última', async () => {
    const { roteador } = abrir('/transacoes?pagina=9', {
      lista: () => respostaJson({ ...PAGINA, totalItens: 45, totalPaginas: 3 }),
    })
    await waitFor(() => {
      expect(roteador.state.location.search).toBe('?pagina=3')
    })
  })

  it('sem nenhuma transação, convida a registrar a primeira', async () => {
    abrir('/transacoes', { lista: () => respostaJson(PAGINA_VAZIA) })
    expect(await screen.findByRole('heading', { name: 'Nenhuma transação ainda' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar a primeira transação' })).toHaveAttribute(
      'href',
      '/transacoes/nova',
    )
  })

  it('sem resultado nos filtros, oferece limpar', async () => {
    const { usuario, roteador } = abrir('/transacoes?ativo=ADA&tipo=COMPRA', {
      lista: () => respostaJson(PAGINA_VAZIA),
    })
    expect(await screen.findByRole('heading', { name: 'Nenhuma transação com esses filtros' })).toBeInTheDocument()
    // o do estado vazio (o outro fica nos filtros)
    const [, doEstadoVazio] = screen.getAllByRole('button', { name: 'Limpar filtros' })
    if (!doEstadoVazio) throw new Error('sem o botão do estado vazio')
    await usuario.click(doEstadoVazio)
    await waitFor(() => {
      expect(roteador.state.location.search).toBe('')
    })
  })

  it('mostra o erro da lista com o tentar de novo', async () => {
    abrir('/transacoes', {
      lista: () => respostaJson({ title: 'Erro', status: 500, detail: 'Falhou.' }, 500),
    })
    expect(await screen.findByRole('heading', { name: 'Não foi possível carregar as transações' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})

describe('Editar transação', () => {
  async function abrirEdicao(cenario: Cenario = {}) {
    const aberto = abrir('/transacoes?ativo=BTC', cenario)
    await aberto.usuario.click(
      within(await linha(1)).getByRole('link', {
        name: 'Editar: Venda de 0,1 BTC em 25/11/2026 10:00',
      }),
    )
    const janela = await screen.findByRole('dialog', { name: 'Editar transação' })
    await within(janela).findByText(/Na carteira, sem esta transação:/)
    return { ...aberto, janela }
  }

  it('abre sobre a lista com os valores da transação, sem trocar o preço pela cotação', async () => {
    const { janela, roteador } = await abrirEdicao()
    expect(roteador.state.location.pathname).toBe('/transacoes/12/editar')
    expect(roteador.state.location.search).toBe('?ativo=BTC')
    expect(within(janela).getByRole('button', { name: 'Venda' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(janela).getByLabelText('Ativo')).toHaveValue('BTC')
    expect(within(janela).getByLabelText('Quantidade de BTC')).toHaveValue('0,1')
    expect(within(janela).getByLabelText('Preço unitário (US$)')).toHaveValue('70000')
    expect(within(janela).getByLabelText('Corretora')).toHaveValue('Binance')
    expect(within(janela).getByLabelText('Data e hora')).toHaveValue('2026-11-25T10:00')
    expect(within(janela).getByText('Sem mudar, fica a data registrada.')).toBeInTheDocument()
    // a venda editada volta ao saldo: 0,5 + 0,1
    expect(within(janela).getByText(/Na carteira, sem esta transação:/)).toHaveTextContent(
      'Na carteira, sem esta transação: 0,6 BTC',
    )
    expect(within(janela).getByRole('region', { name: 'Prévia' })).toHaveTextContent(
      'Salvar refaz o histórico de BTC',
    )
    expect(document.title).toBe('Editar transação · CriptoVision')
    // a lista continua atrás do diálogo
    expect(screen.getByRole('heading', { name: 'Transações', level: 1, hidden: true })).toBeInTheDocument()
  })

  it('salva com o PUT, sem a data quando ela não mudou, e volta à lista com a confirmação', async () => {
    const { janela, usuario, fetchFalso, roteador } = await abrirEdicao({
      transacao12: (opcoes) =>
        opcoes?.method === 'PUT' ? respostaJson({ ...VENDA, quantidade: '0.6' }) : respostaJson(VENDA),
    })
    await usuario.click(within(janela).getByRole('button', { name: 'Vender tudo' }))
    expect(within(janela).getByLabelText('Quantidade de BTC')).toHaveValue('0,6')
    await usuario.click(within(janela).getByRole('button', { name: 'Salvar alteração' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Venda de BTC alterada.')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(roteador.state.location.pathname).toBe('/transacoes')
    expect(roteador.state.location.search).toBe('?ativo=BTC')
    expect(chamada(fetchFalso, 'PUT')).toEqual({
      caminho: '/api/v1/transacoes/12',
      corpo: {
        tipo: 'VENDA',
        ticker: 'BTC',
        quantidade: '0.6',
        precoUnitario: '70000',
        taxa: '0',
        data: null,
        corretora: 'Binance',
      },
    })
  })

  it('não envia uma venda maior que o saldo sem a transação editada', async () => {
    const { janela, usuario, fetchFalso } = await abrirEdicao()
    const quantidade = within(janela).getByLabelText('Quantidade de BTC')
    await usuario.clear(quantidade)
    await usuario.type(quantidade, '0,61')
    await usuario.click(within(janela).getByRole('button', { name: 'Salvar alteração' }))
    expect(await within(janela).findByText('Você tem só 0,6 BTC.')).toBeInTheDocument()
    expect(chamada(fetchFalso, 'PUT')).toBeUndefined()
  })

  it('mostra o 409 do servidor e mantém o diálogo aberto', async () => {
    const mensagem = 'A alteração deixaria o histórico inválido: uma venda posterior ficaria sem saldo.'
    const { janela, usuario } = await abrirEdicao({
      transacao12: (opcoes) =>
        opcoes?.method === 'PUT'
          ? respostaJson({ title: 'Conflito', status: 409, detail: mensagem }, 409)
          : respostaJson(VENDA),
    })
    fireEvent.change(within(janela).getByLabelText('Data e hora'), { target: { value: '2026-11-19T09:00' } })
    await usuario.click(within(janela).getByRole('button', { name: 'Salvar alteração' }))
    expect(await within(janela).findByRole('alert')).toHaveTextContent(mensagem)
    expect(screen.getByRole('dialog', { name: 'Editar transação' })).toBeInTheDocument()
  })

  it('fecha sem salvar e volta à lista com os filtros', async () => {
    const { janela, usuario, roteador, fetchFalso } = await abrirEdicao()
    await usuario.click(within(janela).getByRole('button', { name: 'Fechar' }))
    await waitFor(() => {
      expect(roteador.state.location.pathname).toBe('/transacoes')
    })
    expect(roteador.state.location.search).toBe('?ativo=BTC')
    expect(chamada(fetchFalso, 'PUT')).toBeUndefined()
  })

  it('aberta direto pelo endereço, fecha para a lista com os mesmos filtros', async () => {
    const { usuario, roteador } = abrir('/transacoes/12/editar?tipo=VENDA')
    const janela = await screen.findByRole('dialog', { name: 'Editar transação' })
    await within(janela).findByDisplayValue('70000')
    fireEvent(janela, new Event('cancel', { cancelable: true }))
    await waitFor(() => {
      expect(roteador.state.location.pathname).toBe('/transacoes')
    })
    expect(roteador.state.location.search).toBe('?tipo=VENDA')
    expect(usuario).toBeDefined()
  })

  it('avisa quando a transação não existe (ou é de outra conta)', async () => {
    abrir('/transacoes/99/editar', {
      extras: { '/api/v1/transacoes/99': () => respostaJson({ title: 'Não encontrada', status: 404 }, 404) },
    })
    const janela = await screen.findByRole('dialog', { name: 'Editar transação' })
    expect(await within(janela).findByRole('heading', { name: 'Transação não encontrada' })).toBeInTheDocument()
  })

  it('um id que não é número não chega à API', async () => {
    const { fetchFalso } = abrir('/transacoes/abc/editar')
    const janela = await screen.findByRole('dialog', { name: 'Editar transação' })
    expect(within(janela).getByRole('heading', { name: 'Transação não encontrada' })).toBeInTheDocument()
    expect(fetchFalso.mock.calls.some(([entrada]) => urlDa(entrada).pathname.includes('/transacoes/abc'))).toBe(false)
  })
})

describe('Excluir transação', () => {
  async function abrirExclusao(resposta: Resposta) {
    const aberto = abrir('/transacoes', { extras: { '/api/v1/transacoes/7': resposta } })
    await aberto.usuario.click(
      within(await linha(2)).getByRole('button', {
        name: 'Excluir: Compra de 0,6 BTC em 20/11/2026 10:00',
      }),
    )
    const janela = await screen.findByRole('dialog', { name: 'Excluir transação' })
    return { ...aberto, janela }
  }

  it('pede confirmação, exclui e confirma', async () => {
    const { janela, usuario, fetchFalso } = await abrirExclusao(() => new Response(null, { status: 204 }))
    expect(janela).toHaveTextContent('Compra de 0,6 BTC em 20/11/2026 10:00')
    expect(janela).toHaveTextContent('US$ 36.000,00 a US$ 60.000,00')
    expect(janela).toHaveTextContent('O histórico de BTC é refeito sem ela')
    const consultasAntes = consultasDaLista(fetchFalso).length

    await usuario.click(within(janela).getByRole('button', { name: 'Excluir' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Compra de BTC excluída.')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(chamada(fetchFalso, 'DELETE')?.caminho).toBe('/api/v1/transacoes/7')
    // a lista foi buscada de novo
    expect(consultasDaLista(fetchFalso).length).toBeGreaterThan(consultasAntes)
  })

  it('mostra o 409 quando a exclusão deixaria uma venda sem saldo', async () => {
    const mensagem = 'Não é possível excluir: uma venda posterior ficaria sem saldo.'
    const { janela, usuario } = await abrirExclusao(() =>
      respostaJson({ title: 'Conflito', status: 409, detail: mensagem }, 409),
    )
    await usuario.click(within(janela).getByRole('button', { name: 'Excluir' }))
    expect(await within(janela).findByRole('alert')).toHaveTextContent(mensagem)
    expect(screen.getByRole('dialog', { name: 'Excluir transação' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('cancela sem excluir', async () => {
    const { janela, usuario, fetchFalso } = await abrirExclusao(() => new Response(null, { status: 204 }))
    await usuario.click(within(janela).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(chamada(fetchFalso, 'DELETE')).toBeUndefined()
  })
})
