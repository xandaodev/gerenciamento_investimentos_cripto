// Estado da sessão do usuário para os componentes: as rotas privadas, as telas
// de entrar e de criar conta e o layout. Quem cuida do token e das renovações é
// o gerenciador (gerenciador.ts); aqui ele só vira um contexto do React.
import { createContext, use, useMemo, useSyncExternalStore, type ReactNode } from 'react'

import type { Credenciais } from '../api/gerado/modelos'
import type { GerenciadorDaSessao, Sessao } from './gerenciador'

export type { MotivoSemSessao, Sessao } from './gerenciador'

export interface ControleDaSessao {
  readonly sessao: Sessao
  readonly entrar: (credenciais: Credenciais) => Promise<void>
  readonly sair: () => Promise<void>
  readonly tentarDeNovo: () => Promise<void>
}

const ContextoDaSessao = createContext<ControleDaSessao | null>(null)

export function ProvedorDaSessao({ controle, children }: { controle: ControleDaSessao; children: ReactNode }) {
  return <ContextoDaSessao value={controle}>{children}</ContextoDaSessao>
}

// O provedor do app: o estado acompanha o gerenciador
export function ProvedorDoGerenciador({
  gerenciador,
  children,
}: {
  gerenciador: GerenciadorDaSessao
  children: ReactNode
}) {
  const sessao = useSyncExternalStore(gerenciador.inscrever, gerenciador.sessao)
  const controle = useMemo<ControleDaSessao>(
    () => ({
      sessao,
      entrar: gerenciador.entrar,
      sair: gerenciador.sair,
      tentarDeNovo: gerenciador.tentarDeNovo,
    }),
    [sessao, gerenciador],
  )
  return <ProvedorDaSessao controle={controle}>{children}</ProvedorDaSessao>
}

export function useSessao(): ControleDaSessao {
  const controle = use(ContextoDaSessao)
  if (!controle) throw new Error('useSessao fora do ProvedorDaSessao.')
  return controle
}
