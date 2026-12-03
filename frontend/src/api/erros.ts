// Como um erro de chamada à API vira texto para o usuário.
//
// A mensagem do ProblemDetail (detail) vem em português e é feita para o usuário,
// então tem preferência. Sem ela, uma mensagem pelo status. Um erro que não é
// ErroDaApi (o fetch falhou antes de ter resposta) é falta de conexão.
import { ErroDaApi } from './cliente-http'

const MENSAGENS_POR_STATUS: Readonly<Record<number, string>> = {
  401: 'Sua sessão expirou. Entre de novo.',
  403: 'Você não tem permissão para fazer isso.',
  404: 'Não encontramos o que você procurou.',
  429: 'Muitas tentativas seguidas. Espere um pouco e tente de novo.',
  503: 'O serviço está indisponível no momento. Tente de novo em instantes.',
}

export const MENSAGEM_SEM_CONEXAO = 'Não foi possível falar com o servidor. Confira a sua conexão.'
export const MENSAGEM_SEM_RESPOSTA = 'O servidor demorou demais para responder. Tente de novo em instantes.'
export const MENSAGEM_GENERICA = 'Algo deu errado. Tente de novo em instantes.'

export function mensagemDoErro(erro: unknown): string {
  if (!(erro instanceof ErroDaApi)) {
    if (erro instanceof TypeError) return MENSAGEM_SEM_CONEXAO
    // o prazo de uma chamada (AbortSignal.timeout) acabou
    if (erro instanceof DOMException && erro.name === 'TimeoutError') return MENSAGEM_SEM_RESPOSTA
    return MENSAGEM_GENERICA
  }
  const detalhe = erro.problema?.detail?.trim()
  if (detalhe) return detalhe
  return MENSAGENS_POR_STATUS[erro.status] ?? MENSAGEM_GENERICA
}

// Código que o usuário pode mandar ao suporte para achar a requisição nos logs
export function codigoParaSuporte(erro: unknown): string | null {
  return erro instanceof ErroDaApi ? erro.requestId : null
}

// Em quantos segundos tentar de novo depois de um 429 (o Retry-After); 0 para
// qualquer outro erro
export function segundosParaTentarDeNovo(erro: unknown): number {
  if (!(erro instanceof ErroDaApi) || erro.status !== 429) return 0
  return erro.segundosParaTentarDeNovo ?? 0
}

const MAXIMO_DE_REPETICOES = 2

// Repetir só o que pode dar certo na próxima vez: falha de rede e erro 5xx.
// Um 4xx (inclusive 401 e 429) repetiria o mesmo erro, ou pioraria o 429.
export function deveRepetirConsulta(falhasAnteriores: number, erro: unknown): boolean {
  if (falhasAnteriores >= MAXIMO_DE_REPETICOES) return false
  if (erro instanceof ErroDaApi) return erro.status >= 500
  return erro instanceof TypeError
}
