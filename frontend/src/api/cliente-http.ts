// Cliente HTTP de todas as chamadas geradas pelo Orval (src/api/gerado).
//
// Chama a API na mesma origem (/api/v1): em produção o Caddy repassa /api para a
// API, e em desenvolvimento o Vite faz o mesmo. Um status de erro vira ErroDaApi,
// com o ProblemDetail da resposta e o X-Request-Id para o suporte. O token de acesso
// e a renovação da sessão entram na etapa 2.6.

import type { ProblemaApi } from './gerado/modelos'

export class ErroDaApi extends Error {
  readonly status: number
  readonly problema: ProblemaApi | null
  readonly requestId: string | null

  constructor(status: number, problema: ProblemaApi | null, requestId: string | null) {
    super(problema?.detail ?? problema?.title ?? `A API respondeu ${status}.`)
    this.name = 'ErroDaApi'
    this.status = status
    this.problema = problema
    this.requestId = requestId
  }
}

const SEM_CORPO = new Set([204, 205, 304])

function ehJson(resposta: Response): boolean {
  const tipo = resposta.headers.get('Content-Type') ?? ''
  return tipo.includes('application/json') || tipo.includes('application/problem+json')
}

export async function clienteHttp<T>(url: string, opcoes: RequestInit = {}): Promise<T> {
  const cabecalhos = new Headers(opcoes.headers)
  cabecalhos.set('Accept', 'application/json, application/problem+json')

  const resposta = await fetch(url, {
    ...opcoes,
    headers: cabecalhos,
    credentials: 'same-origin',
  })

  if (!resposta.ok) {
    const problema = ehJson(resposta) ? ((await resposta.json()) as ProblemaApi) : null
    throw new ErroDaApi(resposta.status, problema, resposta.headers.get('X-Request-Id'))
  }

  if (SEM_CORPO.has(resposta.status) || !ehJson(resposta)) {
    return undefined as T
  }

  return (await resposta.json()) as T
}

// O Orval usa este tipo como o erro dos hooks gerados (TError do TanStack Query)
export type ErrorType<Problema> = ErroDaApi & { readonly problema: Problema | null }
