// Estado da sessão do usuário, lido pelas rotas privadas e pelo layout.
//
// A 2.5 só define o formato e um provedor que recebe o controle pronto. A 2.6
// cria o controle de verdade: token de acesso só em memória, renovação pelo
// cookie ao abrir o app, abrir e encerrar a sessão no /api/v1/sessao.
import { createContext, use, type ReactNode } from 'react'

export type Sessao =
  // ao abrir o app, enquanto a renovação pelo cookie não responde
  | { readonly situacao: 'verificando' }
  | { readonly situacao: 'anonima' }
  | { readonly situacao: 'autenticada'; readonly login: string }

export interface ControleDaSessao {
  readonly sessao: Sessao
  readonly sair: () => Promise<void>
}

// Até a 2.6, ninguém entra: toda rota privada leva ao /entrar
export const SESSAO_ANONIMA: ControleDaSessao = {
  sessao: { situacao: 'anonima' },
  sair: () => Promise.resolve(),
}

const ContextoDaSessao = createContext<ControleDaSessao | null>(null)

export function ProvedorDaSessao({ controle, children }: { controle: ControleDaSessao; children: ReactNode }) {
  return <ContextoDaSessao value={controle}>{children}</ContextoDaSessao>
}

export function useSessao(): ControleDaSessao {
  const controle = use(ContextoDaSessao)
  if (!controle) throw new Error('useSessao fora do ProvedorDaSessao.')
  return controle
}
