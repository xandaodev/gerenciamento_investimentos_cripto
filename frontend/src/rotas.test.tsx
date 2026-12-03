import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { caminhoDeVolta } from './sessao/RotaPrivada'
import { controleDaSessao, renderizarApp, simularApi } from './testes/renderizar'

describe('rotas privadas', () => {
  it('sem sessão, levam ao /entrar', async () => {
    simularApi()
    const { roteador } = renderizarApp({ caminho: '/ativos', controle: controleDaSessao({ situacao: 'anonima', motivo: 'sem-sessao' }) })

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/entrar')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('depois do Sair, levam ao /entrar sem lembrar de onde o usuário veio', async () => {
    simularApi()
    const { roteador } = renderizarApp({ caminho: '/ativos', controle: controleDaSessao({ situacao: 'anonima', motivo: 'saiu' }) })

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(roteador.state.location.state).toBeNull()
  })

  it('sem poder verificar a sessão, mostram o erro e deixam tentar de novo', async () => {
    simularApi()
    const controle = controleDaSessao({ situacao: 'indisponivel', erro: new TypeError('Failed to fetch') })
    const { usuario } = renderizarApp({ caminho: '/', controle })

    const alerta = await screen.findByRole('alert')
    expect(alerta).toHaveTextContent('Não foi possível verificar a sua sessão')
    expect(alerta).toHaveTextContent('Não foi possível falar com o servidor. Confira a sua conexão.')
    await usuario.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(controle.tentarDeNovo).toHaveBeenCalledOnce()
  })

  it('enquanto a sessão é verificada, mostram o carregamento', () => {
    simularApi()
    renderizarApp({ caminho: '/', controle: controleDaSessao({ situacao: 'verificando' }) })

    expect(screen.getByText('Carregando')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('com sessão, mostram o layout e a tela', async () => {
    simularApi()
    renderizarApp({ caminho: '/' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Visão geral' })).toBeInTheDocument()
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo')
    expect(screen.getByRole('link', { name: /TradingView Lightweight Charts/ })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    )
  })

  it('a navegação marca a tela atual e troca de tela', async () => {
    simularApi()
    const { usuario, roteador } = renderizarApp({ caminho: '/' })
    const [cabecalho] = screen.getAllByRole('navigation', { name: 'Navegação principal' })
    if (!cabecalho) throw new Error('sem navegação')

    expect(within(cabecalho).getByRole('link', { name: 'Visão geral' })).toHaveAttribute('aria-current', 'page')
    await usuario.click(within(cabecalho).getByRole('link', { name: 'Ativos' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Ativos' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/ativos')
    expect(within(cabecalho).getByRole('link', { name: 'Ativos' })).toHaveAttribute('aria-current', 'page')
    expect(within(cabecalho).getByRole('link', { name: 'Visão geral' })).not.toHaveAttribute('aria-current')
  })

  it('não mostram Alocação, Alertas nem Imposto de Renda (decisão I)', async () => {
    simularApi()
    renderizarApp({ caminho: '/' })
    await screen.findByRole('heading', { level: 1, name: 'Visão geral' })

    for (const nome of ['Alocação', 'Alertas', 'Imposto de Renda']) {
      expect(screen.queryByRole('link', { name: nome })).not.toBeInTheDocument()
    }
  })

  it('a barra do celular leva à nova transação e ao Mais', async () => {
    simularApi()
    const { usuario } = renderizarApp({ caminho: '/' })
    const [, barra] = screen.getAllByRole('navigation', { name: 'Navegação principal' })
    if (!barra) throw new Error('sem barra inferior')

    await usuario.click(within(barra).getByRole('link', { name: 'Nova transação' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Nova transação' })).toBeInTheDocument()

    await usuario.click(within(barra).getByRole('link', { name: 'Mais' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Mais' })).toBeInTheDocument()
  })
})

describe('rotas públicas', () => {
  it('quem já entrou e abre o /entrar volta para onde ia', async () => {
    simularApi()
    const { roteador } = renderizarApp({ caminho: '/entrar' })

    expect(await screen.findByRole('heading', { level: 1, name: 'Visão geral' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/')
  })

  it('um caminho desconhecido mostra a página não encontrada', async () => {
    simularApi()
    renderizarApp({ caminho: '/nao-existe', controle: controleDaSessao({ situacao: 'anonima', motivo: 'sem-sessao' }) })

    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('caminhoDeVolta', () => {
  it('volta ao caminho do app que levou ao /entrar', () => {
    expect(caminhoDeVolta({ de: { pathname: '/ativos', search: '?t=BTC', hash: '#velas' } })).toBe(
      '/ativos?t=BTC#velas',
    )
  })

  it('nunca leva para fora do app', () => {
    expect(caminhoDeVolta({ de: { pathname: '//outro-site.com/x' } })).toBe('/')
    expect(caminhoDeVolta({ de: { pathname: 'https://outro-site.com' } })).toBe('/')
    // o navegador lê a barra invertida e a tabulação como parte de "//outro-site"
    expect(caminhoDeVolta({ de: { pathname: '/\\outro-site.com/x' } })).toBe('/')
    expect(caminhoDeVolta({ de: { pathname: '/\t/outro-site.com/x' } })).toBe('/')
    expect(caminhoDeVolta({ de: { pathname: '/', search: '', hash: '' } })).toBe('/')
    expect(caminhoDeVolta({ de: { pathname: 42 } })).toBe('/')
    expect(caminhoDeVolta(null)).toBe('/')
    expect(caminhoDeVolta(undefined)).toBe('/')
  })
})
