import { act, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ErroDaApi } from '../../api/cliente-http'
import { formatarEspera, useContagemRegressiva } from '../../formularios/useContagemRegressiva'
import { controleDaSessao, renderizarApp, respostaJson, simularApi } from '../../testes/renderizar'
import { estadoDeVolta, loginDaContaCriada, normalizarLogin } from './acesso'
import { MENSAGEM_DO_FORMATO_DO_LOGIN } from './PaginaDeCadastro'

const SEM_SESSAO = { situacao: 'anonima', motivo: 'sem-sessao' } as const

function anonimo() {
  return controleDaSessao(SEM_SESSAO)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('tela de entrar', () => {
  it('confere os campos antes de chamar a API', async () => {
    simularApi()
    const controle = anonimo()
    const { usuario } = renderizarApp({ caminho: '/entrar', controle })

    await usuario.click(await screen.findByRole('button', { name: 'Entrar' }))

    expect(screen.getByLabelText('Login')).toHaveAccessibleDescription('Preencha este campo.')
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Preencha este campo.')
    expect(controle.entrar).not.toHaveBeenCalled()
  })

  it('entra com o login normalizado', async () => {
    simularApi()
    const controle = anonimo()
    const { usuario } = renderizarApp({ caminho: '/entrar', controle })

    await usuario.type(await screen.findByLabelText('Login'), '  Ana.Souza ')
    await usuario.type(screen.getByLabelText('Senha'), 'senha-forte-1')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(controle.entrar).toHaveBeenCalledWith({ login: 'ana.souza', senha: 'senha-forte-1' })
  })

  it('mostra a mensagem da API quando a senha está errada', async () => {
    simularApi()
    const controle = anonimo()
    vi.mocked(controle.entrar).mockRejectedValueOnce(
      new ErroDaApi(401, { status: 401, detail: 'Login ou senha inválidos.' }, 'r-1'),
    )
    const { usuario } = renderizarApp({ caminho: '/entrar', controle })

    await usuario.type(await screen.findByLabelText('Login'), 'ana.souza')
    await usuario.type(screen.getByLabelText('Senha'), 'errada')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Login ou senha inválidos.')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })

  it('depois de um 429, espera o Retry-After para deixar tentar de novo', async () => {
    simularApi()
    const controle = anonimo()
    vi.mocked(controle.entrar).mockRejectedValueOnce(
      new ErroDaApi(429, { status: 429, detail: 'Muitas tentativas. Tente novamente em 42 segundos.' }, 'r-2', 42),
    )
    const { usuario } = renderizarApp({ caminho: '/entrar', controle })

    await usuario.type(await screen.findByLabelText('Login'), 'ana.souza')
    await usuario.type(screen.getByLabelText('Senha'), 'senha-forte-1')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente novamente em 42 segundos.')
    expect(screen.getByRole('button', { name: 'Aguarde 0:42' })).toBeDisabled()
  })

  it('avisa quando a sessão expirou durante o uso', async () => {
    simularApi()
    renderizarApp({ caminho: '/entrar', controle: controleDaSessao({ situacao: 'anonima', motivo: 'expirou' }) })

    expect(await screen.findByRole('status')).toHaveTextContent('Sua sessão expirou. Entre de novo para continuar.')
  })

  it('não mostra o aviso de sessão expirada para quem só abriu o app ou saiu', async () => {
    simularApi()
    renderizarApp({ caminho: '/entrar', controle: controleDaSessao({ situacao: 'anonima', motivo: 'saiu' }) })

    await screen.findByRole('heading', { level: 1, name: 'Entrar' })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('enquanto a sessão é verificada, não mostra o formulário', () => {
    simularApi()
    renderizarApp({ caminho: '/entrar', controle: controleDaSessao({ situacao: 'verificando' }) })

    expect(screen.getByText('Carregando')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('a senha pode ser mostrada', async () => {
    simularApi()
    const { usuario } = renderizarApp({ caminho: '/entrar', controle: anonimo() })
    const senha = await screen.findByLabelText('Senha')
    const mostrar = screen.getByRole('button', { name: 'Mostrar senha' })

    expect(senha).toHaveAttribute('type', 'password')
    expect(mostrar).toHaveAttribute('aria-pressed', 'false')
    await usuario.click(mostrar)
    expect(senha).toHaveAttribute('type', 'text')
    expect(mostrar).toHaveAttribute('aria-pressed', 'true')
  })

  it('o formulário usa POST, para a senha nunca ir para a URL', async () => {
    simularApi()
    renderizarApp({ caminho: '/entrar', controle: anonimo() })

    const formulario = (await screen.findByLabelText('Senha')).closest('form')
    expect(formulario).toHaveAttribute('method', 'post')
    expect(screen.getByLabelText('Senha')).toHaveAttribute('autocomplete', 'current-password')
  })

  it('o link de criar conta leva o caminho de volta', async () => {
    simularApi()
    const { usuario, roteador } = renderizarApp({ caminho: '/ativos', controle: anonimo() })

    await usuario.click(await screen.findByRole('link', { name: 'Criar conta' }))

    expect(roteador.state.location.pathname).toBe('/cadastro')
    expect(roteador.state.location.state).toEqual({ de: expect.objectContaining({ pathname: '/ativos' }) as unknown })
  })
})

describe('tela de criar conta', () => {
  async function preencher(usuario: ReturnType<typeof renderizarApp>['usuario'], login: string, senha: string) {
    if (login) await usuario.type(await screen.findByLabelText('Login'), login)
    if (senha) await usuario.type(screen.getByLabelText('Senha'), senha)
    await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
  }

  it('explica as regras do login e da senha em português', async () => {
    simularApi()
    const { usuario } = renderizarApp({ caminho: '/cadastro', controle: anonimo() })

    await preencher(usuario, 'ana souza', '123')

    expect(screen.getByLabelText('Login')).toHaveAccessibleDescription(
      `De 3 a 100 caracteres: letras sem acento, números, ponto, hífen e underline. ${MENSAGEM_DO_FORMATO_DO_LOGIN}`,
    )
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(
      'De 8 a 64 caracteres. Use pelo menos 8 caracteres.',
    )
  })

  it('cria a conta e entra com o mesmo login e a mesma senha', async () => {
    let corpo: unknown = null
    simularApi({
      '/api/v1/contas': (opcoes) => {
        corpo = JSON.parse(opcoes?.body as string)
        return respostaJson({ login: 'ana.souza' }, 201)
      },
    })
    const controle = anonimo()
    const { usuario } = renderizarApp({ caminho: '/cadastro', controle })

    await preencher(usuario, ' Ana.Souza', 'senha-forte-1')

    await vi.waitFor(() => {
      expect(controle.entrar).toHaveBeenCalledWith({ login: 'ana.souza', senha: 'senha-forte-1' })
    })
    expect(corpo).toEqual({ login: 'ana.souza', senha: 'senha-forte-1' })
  })

  it('um login já cadastrado aparece no campo do login', async () => {
    simularApi({
      '/api/v1/contas': () =>
        respostaJson({ status: 409, title: 'Login já cadastrado', detail: 'O login informado já está cadastrado.' }, 409),
    })
    const controle = anonimo()
    const { usuario } = renderizarApp({ caminho: '/cadastro', controle })

    await preencher(usuario, 'ana.souza', 'senha-forte-1')

    await vi.waitFor(() => {
      expect(screen.getByLabelText('Login')).toHaveAccessibleDescription(
        'De 3 a 100 caracteres: letras sem acento, números, ponto, hífen e underline. O login informado já está cadastrado.',
      )
    })
    expect(controle.entrar).not.toHaveBeenCalled()
  })

  it('muitos cadastros seguidos: espera o Retry-After', async () => {
    simularApi({
      '/api/v1/contas': () =>
        respostaJson({ status: 429, detail: 'Muitas tentativas. Tente novamente em 2 minutos.' }, 429, {
          'Retry-After': '90',
        }),
    })
    const { usuario } = renderizarApp({ caminho: '/cadastro', controle: anonimo() })

    await preencher(usuario, 'ana.souza', 'senha-forte-1')

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente novamente em 2 minutos.')
    expect(screen.getByRole('button', { name: 'Aguarde 1:30' })).toBeDisabled()
  })

  it('se a conta foi criada mas a sessão não abriu, leva à tela de entrar com o login', async () => {
    simularApi({ '/api/v1/contas': () => respostaJson({ login: 'ana.souza' }, 201) })
    const controle = anonimo()
    vi.mocked(controle.entrar).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const { usuario, roteador } = renderizarApp({ caminho: '/cadastro', controle })

    await preencher(usuario, 'ana.souza', 'senha-forte-1')

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/entrar')
    expect(screen.getByRole('status')).toHaveTextContent('Conta criada. Entre com o seu login e a sua senha.')
    expect(screen.getByLabelText('Login')).toHaveValue('ana.souza')
  })
})

describe('regras das telas de acesso', () => {
  it('normalizam o login como a API', () => {
    expect(normalizarLogin('  Ana.Souza ')).toBe('ana.souza')
  })

  it('passam adiante só o caminho de volta', () => {
    expect(estadoDeVolta({ de: { pathname: '/ativos' }, contaCriada: 'x' })).toEqual({ de: { pathname: '/ativos' } })
    expect(estadoDeVolta(null)).toEqual({})
  })

  it('só aceitam um login de conta criada que pareça um login', () => {
    expect(loginDaContaCriada({ contaCriada: 'ana.souza' })).toBe('ana.souza')
    expect(loginDaContaCriada({ contaCriada: '' })).toBeNull()
    expect(loginDaContaCriada({ contaCriada: 'x'.repeat(101) })).toBeNull()
    expect(loginDaContaCriada({ contaCriada: 42 })).toBeNull()
    expect(loginDaContaCriada(undefined)).toBeNull()
  })
})

describe('contagem regressiva', () => {
  it('conta até zero, um segundo por vez', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useContagemRegressiva())
    // cada segundo agenda o próximo depois de renderizar
    const passarUmSegundo = () => {
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    }

    act(() => {
      result.current.iniciar(2.2)
    })
    expect(result.current.segundos).toBe(3)
    passarUmSegundo()
    expect(result.current.segundos).toBe(2)
    passarUmSegundo()
    passarUmSegundo()
    expect(result.current.segundos).toBe(0)
    passarUmSegundo()
    expect(result.current.segundos).toBe(0)
  })

  it('formata em minutos e segundos', () => {
    expect(formatarEspera(42)).toBe('0:42')
    expect(formatarEspera(899)).toBe('14:59')
    expect(formatarEspera(60)).toBe('1:00')
  })
})
