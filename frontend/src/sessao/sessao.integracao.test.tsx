// O app inteiro com o gerenciador da sessão de verdade (só a API é simulada):
// abrir sem sessão, entrar, a sessão expirar no meio do uso e sair
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderizarAppComSessao, respostaJson, simularApi, type Resposta } from '../testes/renderizar'

function sessaoAberta(token: string): Response {
  return respostaJson({ login: 'ana.souza', tokenAcesso: token, expiraEm: '2026-12-03T12:10:00Z' }, 200, {
    Date: 'Thu, 03 Dec 2026 12:00:00 GMT',
  })
}

const semSessao = () => respostaJson({ status: 401, detail: 'A sessão expirou ou foi encerrada. Entre de novo.' }, 401)

// Cada chamada ao caminho recebe a próxima resposta; a última se repete
function emSequencia(...respostas: (() => Response)[]): Resposta {
  let vez = 0
  return () => {
    const resposta = respostas[Math.min(vez, respostas.length - 1)]
    vez += 1
    if (!resposta) throw new Error('Sequência vazia.')
    return resposta()
  }
}

function caminhoDe(entrada: RequestInfo | URL): string {
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
  return new URL(url, 'http://localhost').pathname
}

function autorizacoes(fetchFalso: ReturnType<typeof simularApi>, caminho: string): (string | null)[] {
  return fetchFalso.mock.calls
    .filter(([entrada]) => caminhoDe(entrada) === caminho)
    .map(([, opcoes]) => new Headers(opcoes?.headers).get('Authorization'))
}

describe('sessão no app', () => {
  it('sem sessão, entrar leva de volta à tela pedida, com o token nas chamadas', async () => {
    const fetchFalso = simularApi({
      '/api/v1/sessao/renovacao': semSessao,
      '/api/v1/sessao': () => sessaoAberta('t1'),
    })
    const { usuario, roteador } = renderizarAppComSessao({ caminho: '/ativos' })

    await usuario.type(await screen.findByLabelText('Login'), 'ana.souza')
    await usuario.type(screen.getByLabelText('Senha'), 'senha-forte-1')
    await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Ativos' })).toBeInTheDocument()
    expect(roteador.state.location.pathname).toBe('/ativos')
    await usuario.click(within(screen.getByRole('banner')).getByRole('button', { name: 'Conta' }))
    expect(screen.getByText('Conectado como ana.souza')).toBeVisible()
    await screen.findByText(/PTAX de 02\/12/)
    expect(autorizacoes(fetchFalso, '/api/v1/cambio/usd-brl')).toEqual(['Bearer t1'])
  })

  it('a sessão que expira durante o uso leva ao /entrar com o aviso', async () => {
    simularApi({
      '/api/v1/sessao/renovacao': emSequencia(() => sessaoAberta('t1'), semSessao),
      // o token foi revogado (ex.: troca de senha noutro dispositivo)
      '/api/v1/cambio/usd-brl': () => respostaJson({ status: 401, detail: 'Token inválido.' }, 401),
    })
    const { roteador } = renderizarAppComSessao({ caminho: '/simulacoes' })

    expect(await screen.findByRole('status')).toHaveTextContent('Sua sessão expirou. Entre de novo para continuar.')
    expect(roteador.state.location.pathname).toBe('/entrar')
    // depois de entrar de novo, volta para onde estava
    expect(roteador.state.location.state).toEqual({
      de: expect.objectContaining({ pathname: '/simulacoes' }) as unknown,
    })
  })

  it('sair encerra a sessão no servidor, limpa o cache e volta ao /entrar', async () => {
    const fetchFalso = simularApi({
      '/api/v1/sessao/renovacao': () => sessaoAberta('t1'),
      '/api/v1/sessao/encerramento': () => new Response(null, { status: 204 }),
    })
    const { usuario, roteador, cliente } = renderizarAppComSessao({ caminho: '/' })
    const banner = within(await screen.findByRole('banner'))
    await banner.findByText(/PTAX de 02\/12/)

    await usuario.click(banner.getByRole('button', { name: 'Conta' }))
    await usuario.click(banner.getByRole('button', { name: 'Sair' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(roteador.state.location.state).toBeNull()
    expect(cliente.getQueryCache().getAll()).toHaveLength(0)
    expect(fetchFalso.mock.calls.some(([entrada]) => caminhoDe(entrada) === '/api/v1/sessao/encerramento')).toBe(true)
  })
})
