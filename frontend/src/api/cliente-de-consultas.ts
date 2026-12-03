import { QueryClient } from '@tanstack/react-query'

import { deveRepetirConsulta } from './erros'

// O cache do TanStack Query, com as regras comuns a todas as consultas
export function criarClienteDeConsultas(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: deveRepetirConsulta,
        // 30 s sem buscar de novo o que acabou de chegar; cada consulta pode mudar
        staleTime: 30_000,
      },
      mutations: {
        // uma escrita nunca é repetida sozinha: poderia gravar duas vezes
        retry: false,
      },
    },
  })
}
