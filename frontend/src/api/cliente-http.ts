// Cliente HTTP de todas as chamadas à API: as geradas pelo Orval (src/api/gerado,
// pelo mutator clienteHttp) e as da sessão (sessao/gerenciador.ts, pelo
// enviarParaApi).
//
// Chama a API na mesma origem (/api/v1): em produção o Caddy repassa /api para a
// API, e em desenvolvimento o Vite faz o mesmo. Um status de erro vira ErroDaApi,
// com o ProblemDetail da resposta, o X-Request-Id para o suporte e, num 429, a
// espera do Retry-After.
//
// Rotas privadas: o token de acesso vai no Authorization, entregue pela sessão
// (ligada por usarAutenticacao). Um 401 pede à sessão uma renovação e repete a
// chamada uma vez, com o token novo. As rotas da sessão e do cadastro são públicas:
// vão sem token, e um 401 delas é a própria resposta (senha errada, sessão
// acabada), nunca motivo para renovar.

import type { ProblemaApi } from './gerado/modelos'

export class ErroDaApi extends Error {
  readonly status: number
  readonly problema: ProblemaApi | null
  readonly requestId: string | null
  // do Retry-After de um 429: em quantos segundos tentar de novo
  readonly segundosParaTentarDeNovo: number | null

  constructor(
    status: number,
    problema: ProblemaApi | null,
    requestId: string | null,
    segundosParaTentarDeNovo: number | null = null,
  ) {
    super(problema?.detail ?? problema?.title ?? `A API respondeu ${status}.`)
    this.name = 'ErroDaApi'
    this.status = status
    this.problema = problema
    this.requestId = requestId
    this.segundosParaTentarDeNovo = segundosParaTentarDeNovo
  }
}

export interface RespostaDaApi<T> {
  readonly corpo: T
  readonly cabecalhos: Headers
}

// A renovação e o encerramento exigem este cabeçalho (proteção contra CSRF da
// 2.2): um formulário de outro site não consegue mandá-lo
export const CABECALHO_DA_SESSAO = 'X-CriptoVision-Sessao'
const CAMINHO_DA_SESSAO = '/api/v1/sessao'
// Só o cadastro em si é público: uma rota de conta futura abaixo dele (a 3.2
// traz a conta e a senha no v1) é privada e leva o token
const CAMINHO_DO_CADASTRO = '/api/v1/contas'

const SEM_CORPO = new Set([204, 205, 304])

function ehJson(resposta: Response): boolean {
  const tipo = resposta.headers.get('Content-Type') ?? ''
  return tipo.includes('application/json') || tipo.includes('application/problem+json')
}

// O endereço resolvido como o fetch faria. As URLs geradas são relativas; uma de
// outra origem nunca recebe o token
function enderecoDe(url: string): URL {
  return new URL(url, window.location.origin)
}

function ehDaRota(caminho: string, rota: string): boolean {
  return caminho === rota || caminho.startsWith(`${rota}/`)
}

// A sessão inteira (login, renovação, encerramento) e o cadastro, só ele
function ehRotaPublica(endereco: URL): boolean {
  return ehDaRota(endereco.pathname, CAMINHO_DA_SESSAO) || endereco.pathname === CAMINHO_DO_CADASTRO
}

// Retry-After em segundos (o formato que a API usa); uma data HTTP fica de fora
function segundosDoRetryAfter(resposta: Response): number | null {
  const valor = resposta.headers.get('Retry-After')?.trim() ?? ''
  return /^\d+$/.test(valor) ? Number(valor) : null
}

async function lerProblema(resposta: Response): Promise<ProblemaApi | null> {
  if (!ehJson(resposta)) return null
  try {
    return (await resposta.json()) as ProblemaApi
  } catch {
    return null
  }
}

// A chamada em si, sem token e sem renovação
export async function enviarParaApi<T>(url: string, opcoes: RequestInit = {}): Promise<RespostaDaApi<T>> {
  const cabecalhos = new Headers(opcoes.headers)
  cabecalhos.set('Accept', 'application/json, application/problem+json')
  if (ehDaRota(enderecoDe(url).pathname, CAMINHO_DA_SESSAO)) {
    cabecalhos.set(CABECALHO_DA_SESSAO, '1')
  }

  const resposta = await fetch(url, {
    ...opcoes,
    headers: cabecalhos,
    // o cookie da sessão só vai para a mesma origem
    credentials: 'same-origin',
  })

  if (!resposta.ok) {
    throw new ErroDaApi(
      resposta.status,
      await lerProblema(resposta),
      resposta.headers.get('X-Request-Id'),
      segundosDoRetryAfter(resposta),
    )
  }

  if (SEM_CORPO.has(resposta.status) || !ehJson(resposta)) {
    return { corpo: undefined as T, cabecalhos: resposta.headers }
  }
  return { corpo: (await resposta.json()) as T, cabecalhos: resposta.headers }
}

// O que o cliente precisa da sessão para chamar as rotas privadas
export interface AutenticacaoDasChamadas {
  // o token para a próxima chamada (renovado antes, se já está para vencer), ou
  // null sem sessão
  tokenParaEnviar(): Promise<string | null>
  // a API recusou o token enviado: devolve um token novo (renovando, se nenhuma
  // outra chamada já renovou), ou null se a sessão acabou
  tokenRecusado(tokenEnviado: string | null): Promise<string | null>
}

let autenticacao: AutenticacaoDasChamadas | null = null

// Liga a sessão do app ao cliente (App.tsx); os testes ligam a deles
export function usarAutenticacao(nova: AutenticacaoDasChamadas | null): void {
  autenticacao = nova
}

function comToken(opcoes: RequestInit, token: string | null): RequestInit {
  if (token === null) return opcoes
  const cabecalhos = new Headers(opcoes.headers)
  cabecalhos.set('Authorization', `Bearer ${token}`)
  return { ...opcoes, headers: cabecalhos }
}

function ehNaoAutorizado(erro: unknown): erro is ErroDaApi {
  return erro instanceof ErroDaApi && erro.status === 401
}

// O mutator do Orval: as funções geradas recebem só o corpo da resposta
export async function clienteHttp<T>(url: string, opcoes: RequestInit = {}): Promise<T> {
  const endereco = enderecoDe(url)
  const sessao = autenticacao
  if (sessao === null || ehRotaPublica(endereco) || endereco.origin !== window.location.origin) {
    return (await enviarParaApi<T>(url, opcoes)).corpo
  }

  const token = await sessao.tokenParaEnviar()
  try {
    return (await enviarParaApi<T>(url, comToken(opcoes, token))).corpo
  } catch (erro) {
    if (!ehNaoAutorizado(erro)) throw erro
    const novo = await sessao.tokenRecusado(token)
    if (novo === null) throw erro
    // uma vez só: um segundo 401 vai para quem chamou
    return (await enviarParaApi<T>(url, comToken(opcoes, novo))).corpo
  }
}

// O Orval usa este tipo como o erro dos hooks gerados (TError do TanStack Query)
export type ErrorType<Problema> = ErroDaApi & { readonly problema: Problema | null }
