import { useObterAtivo, useObterResumo } from '../api/gerado/criptovision'

// O resumo e o detalhe de um ativo são refeitos a cada minuto com a aba
// visível: é o TTL do cache de cotações do backend (cotacoes.cache.ttl). Com a
// aba escondida, o TanStack Query para de buscar (refetchIntervalInBackground é
// falso por padrão)
export const INTERVALO_DE_ATUALIZACAO_MS = 60_000

// O resumo da carteira, o mesmo cache na Visão geral e em Ativos
export function useResumo() {
  return useObterResumo({ query: { refetchInterval: INTERVALO_DE_ATUALIZACAO_MS } })
}

// O detalhe de um ativo da carteira (posição, métricas e transações dele)
export function useDetalheDoAtivo(ticker: string) {
  return useObterAtivo(ticker, { query: { refetchInterval: INTERVALO_DE_ATUALIZACAO_MS } })
}
