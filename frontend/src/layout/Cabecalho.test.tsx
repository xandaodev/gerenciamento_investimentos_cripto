import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CHAVE_DA_MOEDA } from '../moeda/moeda'
import { CAMBIO_PADRAO, controleDaSessao, renderizarApp, respostaJson, simularApi } from '../testes/renderizar'

function cabecalho() {
  return within(screen.getByRole('banner'))
}

describe('Cabecalho', () => {
  it('mostra o dólar com a variação e a data do boletim', async () => {
    simularApi()
    renderizarApp()

    const banner = cabecalho()
    // a forma longa (desktop) e a curta (celular) estão no DOM; o CSS mostra uma
    expect(await banner.findAllByText('R$ 5,40')).toHaveLength(2)
    expect(banner.getByText('+0,32%')).toBeInTheDocument()
    expect(banner.getByText(/PTAX de 02\/12/)).toBeInTheDocument()
    expect(banner.getByText(/não é uma cotação em tempo real/)).toBeInTheDocument()
  })

  it('sem boletim anterior, não mostra variação', async () => {
    simularApi({ '/api/v1/cambio/usd-brl': () => respostaJson({ ...CAMBIO_PADRAO, variacao: null }) })
    renderizarApp()

    expect(await cabecalho().findByText(/PTAX de 02\/12/)).toBeInTheDocument()
    expect(cabecalho().queryByText(/%$/)).not.toBeInTheDocument()
  })

  it('avisa quando o dólar não está disponível, sem inventar valor', async () => {
    simularApi({
      '/api/v1/cambio/usd-brl': () => respostaJson({ status: 503, detail: 'Sem boletim da PTAX.' }, 503),
    })
    renderizarApp()

    expect(await cabecalho().findByText('Dólar indisponível')).toBeInTheDocument()
    expect(cabecalho().queryByText(/R\$/)).not.toBeInTheDocument()
  })

  it('troca a moeda de exibição e guarda a escolha', async () => {
    simularApi()
    const { usuario } = renderizarApp()
    const grupo = within(cabecalho().getByRole('group', { name: 'Moeda de exibição' }))

    expect(grupo.getByRole('button', { name: 'BRL' })).toHaveAttribute('aria-pressed', 'true')
    await usuario.click(grupo.getByRole('button', { name: 'USD' }))

    expect(grupo.getByRole('button', { name: 'USD' })).toHaveAttribute('aria-pressed', 'true')
    expect(grupo.getByRole('button', { name: 'BRL' })).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem(CHAVE_DA_MOEDA)).toBe('USD')
  })

  it('começa com a moeda guardada e ignora um valor inválido', () => {
    simularApi()
    localStorage.setItem(CHAVE_DA_MOEDA, 'USD')
    renderizarApp()
    expect(within(cabecalho().getByRole('group')).getByRole('button', { name: 'USD' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('o menu da conta mostra o login, fecha com Esc e sai', async () => {
    simularApi()
    const controle = controleDaSessao()
    const { usuario } = renderizarApp({ controle })
    const botaoDaConta = cabecalho().getByRole('button', { name: 'Conta' })

    expect(botaoDaConta).toHaveAttribute('aria-expanded', 'false')
    expect(cabecalho().queryByText('Conectado como ana.souza')).not.toBeVisible()

    await usuario.click(botaoDaConta)
    expect(botaoDaConta).toHaveAttribute('aria-expanded', 'true')
    expect(cabecalho().getByText('Conectado como ana.souza')).toBeVisible()

    await usuario.keyboard('{Escape}')
    expect(botaoDaConta).toHaveAttribute('aria-expanded', 'false')
    expect(botaoDaConta).toHaveFocus()

    await usuario.click(botaoDaConta)
    await usuario.click(cabecalho().getByRole('button', { name: 'Sair' }))
    expect(controle.sair).toHaveBeenCalledOnce()
    // com a sessão encerrada, a rota privada leva ao /entrar (rotas.test.tsx)
  })

  it('o menu da conta avisa quando o servidor não confirma a saída', async () => {
    simularApi()
    const controle = controleDaSessao()
    vi.mocked(controle.sair).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const { usuario } = renderizarApp({ controle })

    await usuario.click(cabecalho().getByRole('button', { name: 'Conta' }))
    await usuario.click(cabecalho().getByRole('button', { name: 'Sair' }))

    expect(await cabecalho().findByRole('alert')).toHaveTextContent(
      'Não foi possível sair: Não foi possível falar com o servidor. Confira a sua conexão.',
    )
    expect(cabecalho().getByRole('button', { name: 'Sair' })).toBeEnabled()
  })

  it('o menu da conta fecha com um clique fora', async () => {
    simularApi()
    const { usuario } = renderizarApp()
    const botaoDaConta = cabecalho().getByRole('button', { name: 'Conta' })

    await usuario.click(botaoDaConta)
    await usuario.click(screen.getByRole('main'))
    expect(botaoDaConta).toHaveAttribute('aria-expanded', 'false')
  })
})
