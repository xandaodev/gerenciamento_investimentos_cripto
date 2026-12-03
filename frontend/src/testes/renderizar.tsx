// Ajudantes dos testes: montar o app inteiro (as mesmas rotas, num roteador em
// memória) e responder às chamadas da API sem rede
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'

import { usarAutenticacao } from '../api/cliente-http'
import type { CambioUsdBrl, ResumoDaCarteira } from '../api/gerado/modelos'
import { ProvedorDaMoeda } from '../moeda/moeda'
import { rotas } from '../rotas'
import { criarGerenciadorDaSessao, travaDaAba } from '../sessao/gerenciador'
import { ProvedorDaSessao, ProvedorDoGerenciador, type ControleDaSessao, type Sessao } from '../sessao/sessao'

// Uma sessão pronta, sem gerenciador: para testar telas e rotas em cada situação
export function controleDaSessao(sessao: Sessao = { situacao: 'autenticada', login: 'ana.souza' }): ControleDaSessao {
  return {
    sessao,
    entrar: vi.fn(() => Promise.resolve()),
    sair: vi.fn(() => Promise.resolve()),
    tentarDeNovo: vi.fn(() => Promise.resolve()),
  }
}

export function respostaJson(corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}): Response {
  const tipo = status >= 400 ? 'application/problem+json' : 'application/json'
  return new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': tipo, ...cabecalhos } })
}

export const CAMBIO_PADRAO: CambioUsdBrl = {
  data: '2026-12-02',
  dataAnterior: '2026-12-01',
  compra: '5.3994',
  venda: '5.4',
  variacao: '0.32',
  publicadaEm: '2026-12-02T16:04:00Z',
}

// Conta sem nenhuma transação: a Visão geral mostra a carteira vazia, sem
// buscar a evolução nem as velas
export const RESUMO_VAZIO: ResumoDaCarteira = {
  ativos: [],
  ativosSemCotacao: [],
  cotacoesAtualizadasEm: null,
  cotacoesParciais: false,
  encerrados: [],
  moeda: 'USDT',
  pnlNaoRealizado: '0',
  pnlRealizado: '0',
  pnlTotal: '0',
  valorTotal: '0',
  variacao24hPercentual: '0',
  variacao24hValor: '0',
}

// Quem responde a uma chamada recebe as opções do fetch (método, cabeçalhos, corpo)
export type Resposta = Response | ((opcoes: RequestInit | undefined) => Response | Promise<Response>)

// Troca o fetch por respostas fixas, por caminho ("/api/v1/cambio/usd-brl").
// O câmbio responde com CAMBIO_PADRAO e o resumo com RESUMO_VAZIO se o teste
// não disser outra coisa; um caminho desconhecido falha o teste.
export function simularApi(respostas: Record<string, Resposta> = {}) {
  const todas: Record<string, Resposta> = {
    '/api/v1/cambio/usd-brl': () => respostaJson(CAMBIO_PADRAO),
    '/api/v1/carteira/resumo': () => respostaJson(RESUMO_VAZIO),
    ...respostas,
  }
  const fetchFalso = vi.fn(async (entrada: RequestInfo | URL, opcoes?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url
    const caminho = new URL(url, 'http://localhost').pathname
    const resposta = todas[caminho]
    if (resposta === undefined) throw new Error(`Chamada inesperada à API: ${caminho}`)
    return typeof resposta === 'function' ? resposta(opcoes) : resposta.clone()
  })
  vi.stubGlobal('fetch', fetchFalso)
  return fetchFalso
}

export function criarClienteDeTeste(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

export function Provedores({ controle, children }: { controle: ControleDaSessao; children: ReactNode }) {
  const [cliente] = useState(criarClienteDeTeste)
  return (
    <QueryClientProvider client={cliente}>
      <ProvedorDaSessao controle={controle}>
        <ProvedorDaMoeda>{children}</ProvedorDaMoeda>
      </ProvedorDaSessao>
    </QueryClientProvider>
  )
}

interface OpcoesDoApp {
  readonly caminho?: string
  readonly controle?: ControleDaSessao
}

export function renderizarApp({ caminho = '/', controle = controleDaSessao() }: OpcoesDoApp = {}) {
  const roteador = createMemoryRouter(rotas, { initialEntries: [caminho] })
  const usuario = userEvent.setup()
  render(
    <Provedores controle={controle}>
      <RouterProvider router={roteador} />
    </Provedores>,
  )
  return { roteador, usuario, controle }
}

// O app com o gerenciador da sessão de verdade, ligado ao cliente HTTP como no
// App.tsx: a sessão começa verificando pelo cookie (a renovação simulada pelo
// teste). Sem trava do navegador nem canal entre abas
export function renderizarAppComSessao({ caminho = '/' }: { readonly caminho?: string } = {}) {
  const cliente = criarClienteDeTeste()
  const gerenciador = criarGerenciadorDaSessao({
    trava: travaDaAba(),
    canal: null,
    aoTrocarDeConta: () => {
      cliente.clear()
    },
  })
  usarAutenticacao(gerenciador)
  void gerenciador.iniciar()
  const roteador = createMemoryRouter(rotas, { initialEntries: [caminho] })
  const usuario = userEvent.setup()
  render(
    <QueryClientProvider client={cliente}>
      <ProvedorDoGerenciador gerenciador={gerenciador}>
        <ProvedorDaMoeda>
          <RouterProvider router={roteador} />
        </ProvedorDaMoeda>
      </ProvedorDoGerenciador>
    </QueryClientProvider>,
  )
  return { roteador, usuario, gerenciador, cliente }
}
