// Moeda de exibição (BRL ou USD), escolhida no cabeçalho e guardada no
// localStorage deste navegador. Na 3.2 a preferência vai para o backend
// (configuracoes_usuario), junto das outras do usuário.
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'

import type { MoedaDeExibicao } from '../formatacao/formatacao'

export const CHAVE_DA_MOEDA = 'criptovision.moeda'
const MOEDA_PADRAO: MoedaDeExibicao = 'BRL'

function ehMoeda(valor: unknown): valor is MoedaDeExibicao {
  return valor === 'BRL' || valor === 'USD'
}

// O localStorage pode estar bloqueado (modo privado de alguns navegadores):
// aí a escolha vale só enquanto a página estiver aberta
function lerPreferencia(): MoedaDeExibicao {
  try {
    const salva = localStorage.getItem(CHAVE_DA_MOEDA)
    return ehMoeda(salva) ? salva : MOEDA_PADRAO
  } catch {
    return MOEDA_PADRAO
  }
}

function gravarPreferencia(moeda: MoedaDeExibicao): void {
  try {
    localStorage.setItem(CHAVE_DA_MOEDA, moeda)
  } catch {
    // sem localStorage, a escolha não sobrevive a um recarregamento
  }
}

interface PreferenciaDeMoeda {
  readonly moeda: MoedaDeExibicao
  readonly definirMoeda: (moeda: MoedaDeExibicao) => void
}

const ContextoDaMoeda = createContext<PreferenciaDeMoeda | null>(null)

export function ProvedorDaMoeda({ children }: { children: ReactNode }) {
  const [moeda, setMoeda] = useState(lerPreferencia)

  const definirMoeda = useCallback((nova: MoedaDeExibicao) => {
    setMoeda(nova)
    gravarPreferencia(nova)
  }, [])

  // a troca feita em outra aba vale também nesta
  useEffect(() => {
    function aoMudarEmOutraAba(evento: StorageEvent) {
      if (evento.key === CHAVE_DA_MOEDA && ehMoeda(evento.newValue)) setMoeda(evento.newValue)
    }
    window.addEventListener('storage', aoMudarEmOutraAba)
    return () => {
      window.removeEventListener('storage', aoMudarEmOutraAba)
    }
  }, [])

  const valor = useMemo(() => ({ moeda, definirMoeda }), [moeda, definirMoeda])
  return <ContextoDaMoeda value={valor}>{children}</ContextoDaMoeda>
}

export function useMoeda(): PreferenciaDeMoeda {
  const preferencia = use(ContextoDaMoeda)
  if (!preferencia) throw new Error('useMoeda fora do ProvedorDaMoeda.')
  return preferencia
}
