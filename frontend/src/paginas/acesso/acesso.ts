// Regras comuns às telas de entrar e de criar conta
import { formatarEspera } from '../../formularios/useContagemRegressiva'

// O login é guardado sem espaços nas pontas e em minúsculas (a API o normaliza
// assim no cadastro); as telas mandam do mesmo jeito
export function normalizarLogin(login: string): string {
  return login.trim().toLowerCase()
}

// Para o register do login: a validação já vê o valor sem espaços nas pontas
export function semEspacosNasPontas(valor: string): string {
  return valor.trim()
}

// Só o caminho de volta passa de uma tela para a outra (nunca o resto do estado)
export function estadoDeVolta(estado: unknown): { readonly de?: unknown } {
  const de = (estado as { de?: unknown } | null)?.de
  return de === undefined ? {} : { de }
}

// A tela de criar conta manda para a de entrar, com o login, quando a conta foi
// criada mas a sessão não abriu
export function loginDaContaCriada(estado: unknown): string | null {
  const login = (estado as { contaCriada?: unknown } | null)?.contaCriada
  return typeof login === 'string' && login.length > 0 && login.length <= 100 ? login : null
}

interface Rotulos {
  readonly parado: string
  readonly enviando: string
}

// O texto do botão de enviar: a espera de um 429 tem preferência
export function rotuloDoEnvio(segundosDeEspera: number, enviando: boolean, rotulos: Rotulos): string {
  if (segundosDeEspera > 0) return `Aguarde ${formatarEspera(segundosDeEspera)}`
  return enviando ? rotulos.enviando : rotulos.parado
}
