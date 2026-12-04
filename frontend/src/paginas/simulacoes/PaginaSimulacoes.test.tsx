import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { ResumoDaCarteira } from '../../api/gerado/modelos'
import { RESUMO_VAZIO, renderizarApp, respostaJson, simularApi } from '../../testes/renderizar'

// Valores em USDT; a PTAX de venda do CAMBIO_PADRAO é 5,40. O BTC é o dos
// casos compartilhados (contratos/simulacoes): 0,0412 com custo de 2.523,50
// (preço médio de 61.250) e cotação de 68.420
const RESUMO: ResumoDaCarteira = {
  ...RESUMO_VAZIO,
  ativos: [
    {
      ticker: 'ETH',
      saldo: '0.85',
      precoMedio: '3120',
      custoTotal: '2652',
      precoAtual: '2985',
      valorAtual: '2537.25',
      cotacaoDisponivel: true,
      cotacaoDesatualizada: true,
      cotacaoAtualizadaEm: '2026-12-03T17:32:10Z',
    },
    {
      ticker: 'LINK',
      saldo: '142.5',
      precoMedio: '13.8',
      custoTotal: '1966.5',
      precoAtual: null,
      valorAtual: null,
      cotacaoDisponivel: false,
    },
    {
      ticker: 'USDT',
      saldo: '500',
      precoMedio: '1',
      custoTotal: '500',
      precoAtual: '1',
      valorAtual: '500',
      cotacaoDisponivel: true,
    },
    {
      ticker: 'BTC',
      saldo: '0.0412',
      precoMedio: '61250',
      custoTotal: '2523.5',
      precoAtual: '68420',
      valorAtual: '2818.904',
      cotacaoDisponivel: true,
    },
  ],
  encerrados: [{ ticker: 'SOL', pnlRealizado: '-12.5' }],
}

function abrir(caminho = '/simulacoes', resumo: ResumoDaCarteira = RESUMO) {
  simularApi({ '/api/v1/carteira/resumo': () => respostaJson(resumo) })
  return renderizarApp({ caminho })
}

async function resultado() {
  return within(await screen.findByRole('region', { name: 'Resultado' }))
}

// o valor de uma métrica do resultado, pelo rótulo
function metrica(rotulo: string): HTMLElement {
  const termo = screen.getByText(rotulo, { selector: 'dt' })
  const valor = termo.nextElementSibling
  if (!(valor instanceof HTMLElement)) throw new Error(`A métrica ${rotulo} não tem valor.`)
  return valor
}

describe('Simulações', () => {
  it('abre a maior posição no preço-alvo, com o alvo 25% acima da cotação', async () => {
    abrir()
    const card = await resultado()

    expect(screen.getByRole('heading', { level: 1, name: 'Simulações' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Preço-alvo/ })).toHaveAttribute('aria-pressed', 'true')
    // o USDT (vale sempre 1) não entra; a ordem é a da Visão geral
    const ativos = within(screen.getByRole('group', { name: 'Ativo' }))
    expect(ativos.getAllByRole('button').map((botao) => botao.textContent)).toEqual(['BTC', 'ETH', 'LINK'])
    expect(ativos.getByRole('button', { name: 'BTC' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Você tem/)).toHaveTextContent('Você tem 0,0412 BTC · preço médio US$ 61.250,00 · hoje US$ 68.420,00')

    expect(screen.getByLabelText('Preço-alvo do BTC (US$)')).toHaveValue('85525')
    // o caso "atalho de +25% sobre a cotação" dos casos compartilhados
    expect(card.getByText(/Se o BTC chegar a US\$ 85\.525,00/)).toBeInTheDocument()
    expect(card.getByText('+US$ 1.000,13')).toBeInTheDocument()
    // 1.000,13 × 5,40 = 5.400,70
    expect(card.getByText('+R$ 5.400,70 · +39,63% sobre o preço médio')).toBeInTheDocument()
    expect(metrica('Posição hoje')).toHaveTextContent('US$ 2.818,90')
    expect(metrica('Posição no alvo')).toHaveTextContent('US$ 3.523,63')
    expect(metrica('Distância do preço de hoje')).toHaveTextContent('+25,00%')
    expect(metrica('Ganho ou perda em relação a hoje')).toHaveTextContent('+US$ 704,73')
    expect(card.getByRole('img', { name: /Régua de preços: preço médio US\$\s61\.250,00, hoje US\$\s68\.420,00, alvo/ })).toBeInTheDocument()
    expect(screen.getByText(/não considera taxas da corretora nem impostos/)).toBeInTheDocument()
  })

  it('os atalhos trocam o alvo, e o resultado acompanha o que é digitado', async () => {
    const { usuario } = abrir()
    const card = await resultado()

    await usuario.click(screen.getByRole('button', { name: '−20%' }))
    expect(screen.getByLabelText('Preço-alvo do BTC (US$)')).toHaveValue('54736')
    // 0,0412 × 54.736 − 2.523,50 = −268,3768
    expect(card.getByText('−US$ 268,38')).toBeInTheDocument()

    const alvo = screen.getByLabelText('Preço-alvo do BTC (US$)')
    await usuario.clear(alvo)
    await usuario.type(alvo, '61250')
    // com o campo vazio, o card do resultado é refeito: busca de novo
    expect((await resultado()).getByText('US$ 0,00')).toBeInTheDocument()

    await usuario.clear(alvo)
    await usuario.type(alvo, '68.420,50')
    expect(screen.getByText('Use só um separador, o das casas decimais, sem separar os milhares.')).toBeInTheDocument()
    expect(screen.getByText('Digite um preço-alvo maior que zero para ver o resultado.')).toBeInTheDocument()
  })

  it('a nova compra mostra o novo preço médio, com as contas do simulador de DCA', async () => {
    abrir('/simulacoes?modo=nova-compra')
    const card = await resultado()

    expect(screen.getByRole('button', { name: /^Nova compra/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Quanto você compraria (US$)')).toHaveValue('500')
    expect(screen.getByLabelText('A que preço (US$)')).toHaveValue('68420')
    // o caso "aporte com dízima, na cotação" dos casos compartilhados
    expect(card.getByText(/Comprando US\$ 500,00 de BTC a US\$ 68\.420,00/)).toBeInTheDocument()
    expect(card.getByText('US$ 62.330,18')).toBeInTheDocument()
    expect(card.getByText('sobe 1,76% (era US$ 61.250,00)')).toBeInTheDocument()
    expect(metrica('Quantidade comprada')).toHaveTextContent('0,0073078 BTC')
    expect(metrica('Nova quantidade total')).toHaveTextContent('0,0485078 BTC')
    expect(metrica('Total investido')).toHaveTextContent('US$ 3.023,50')
    expect(metrica('Do preço da compra ao novo médio')).toHaveTextContent('−8,90%')
  })

  it('a nova compra abaixo do preço médio baixa o médio', async () => {
    const { usuario } = abrir('/simulacoes?modo=nova-compra')
    await resultado()

    const preco = screen.getByLabelText('A que preço (US$)')
    await usuario.clear(preco)
    await usuario.type(preco, '50000')
    // (2.523,50 + 500) ÷ (0,0412 + 0,01) = 59.052,734375
    const card = await resultado()
    expect(card.getByText('US$ 59.052,73')).toBeInTheDocument()
    expect(card.getByText('cai 3,59% (era US$ 61.250,00)')).toBeInTheDocument()
    // de 50.000 a 59.052,73
    expect(metrica('Do preço da compra ao novo médio')).toHaveTextContent('+18,11%')
  })

  it('a venda parcial realiza o lucro de uma fatia na cotação, sem taxa', async () => {
    abrir('/simulacoes?modo=venda-parcial')
    const card = await resultado()

    const fatia = screen.getByLabelText(/Quanto da posição vender/)
    expect(fatia).toHaveValue('25')
    expect(fatia).toHaveAttribute('aria-valuetext', '25%, 0,0103 BTC')
    // o caso "venda parcial de 25% na cotação, sem taxa" dos casos compartilhados
    expect(card.getByText(/Vendendo 25% \(0,0103 BTC\) a US\$ 68\.420,00/)).toBeInTheDocument()
    expect(card.getByText('+US$ 73,85')).toBeInTheDocument()
    expect(metrica('Você recebe')).toHaveTextContent('US$ 704,73')
    expect(metrica('Custo da parte vendida')).toHaveTextContent('US$ 630,88')
    expect(metrica('Fica na posição')).toHaveTextContent('0,0309 BTC')
    expect(metrica('Preço médio que fica')).toHaveTextContent('US$ 61.250,00')

    fireEvent.change(fatia, { target: { value: '100' } })
    expect(card.getByText(/Vendendo 100% \(0,0412 BTC\)/)).toBeInTheDocument()
    // 2.818,904 − 2.523,50
    expect(card.getByText('+US$ 295,40')).toBeInTheDocument()
    expect(metrica('Fica na posição')).toHaveTextContent('0 BTC')
    expect(metrica('Preço médio que fica')).toHaveTextContent('nada: a posição é vendida por inteiro')
  })

  it('troca de modo e de ativo pela URL, e guarda os campos de cada ativo', async () => {
    const { usuario, roteador } = abrir()
    await resultado()

    const alvo = screen.getByLabelText('Preço-alvo do BTC (US$)')
    await usuario.clear(alvo)
    await usuario.type(alvo, '100000')

    await usuario.click(within(screen.getByRole('group', { name: 'Ativo' })).getByRole('button', { name: 'ETH' }))
    expect(roteador.state.location.search).toBe('?ativo=ETH')
    // 2.985 × 1,25
    expect(screen.getByLabelText('Preço-alvo do ETH (US$)')).toHaveValue('3731,25')
    expect(screen.getByText(/A cotação de agora falhou: vale a última guardada/)).toBeInTheDocument()

    await usuario.click(screen.getByRole('button', { name: /^Nova compra/ }))
    expect(roteador.state.location.search).toBe('?ativo=ETH&modo=nova-compra')
    expect(screen.getByLabelText('A que preço (US$)')).toHaveValue('2985')

    await usuario.click(screen.getByRole('button', { name: /^Preço-alvo/ }))
    await usuario.click(within(screen.getByRole('group', { name: 'Ativo' })).getByRole('button', { name: 'BTC' }))
    expect(roteador.state.location.search).toBe('?ativo=BTC')
    expect(screen.getByLabelText('Preço-alvo do BTC (US$)')).toHaveValue('100000')
  })

  it('sem cotação, pede o preço e não inventa os valores de hoje', async () => {
    const { usuario } = abrir('/simulacoes?ativo=LINK')
    await resultado()

    expect(screen.getByText(/Você tem/)).toHaveTextContent('hoje —sem cotação')
    expect(screen.getByLabelText('Preço-alvo do LINK (US$)')).toHaveValue('')
    // o campo abre vazio, sem erro: o card do resultado diz o que falta
    expect(screen.queryByText('Preencha este campo.')).not.toBeInTheDocument()
    expect(screen.getByText('Sem cotação agora: digite o preço-alvo.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Atalhos sobre a cotação de hoje' })).not.toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Preço-alvo do LINK (US$)'), '20')
    // 142,5 × 20 − 1.966,50
    expect((await resultado()).getByText('+US$ 883,50')).toBeInTheDocument()
    expect(metrica('Posição hoje')).toHaveTextContent('sem cotação')
    expect(metrica('Distância do preço de hoje')).toHaveTextContent('sem cotação')

    await usuario.click(screen.getByRole('button', { name: /^Venda parcial/ }))
    expect(screen.getByText('Sem cotação do LINK agora: a venda parcial usa a cotação de hoje.')).toBeInTheDocument()
  })

  it('um ativo da URL sem posição aberta abre a maior posição, com o aviso', async () => {
    abrir('/simulacoes?ativo=SOL')
    await resultado()

    expect(screen.getByRole('region', { name: 'Sem posição aberta em SOL' })).toBeInTheDocument()
    expect(screen.getByLabelText('Preço-alvo do BTC (US$)')).toBeInTheDocument()
  })

  it('sem posição aberta, convida a registrar uma compra', async () => {
    abrir('/simulacoes', { ...RESUMO, ativos: [RESUMO.ativos?.[2] ?? {}] })

    expect(await screen.findByRole('heading', { name: 'Nenhuma posição para simular' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar uma compra' })).toHaveAttribute('href', '/transacoes/nova')
  })

  it('sem o resumo, mostra o erro com a opção de tentar de novo', async () => {
    simularApi({
      '/api/v1/carteira/resumo': () => respostaJson({ status: 503, detail: 'Serviço indisponível.' }, 503),
    })
    renderizarApp({ caminho: '/simulacoes' })

    expect(await screen.findByRole('heading', { name: 'Não foi possível carregar a carteira' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })
})
