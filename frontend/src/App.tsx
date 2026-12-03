import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'

import { criarClienteDeConsultas } from './api/cliente-de-consultas'
import { ProvedorDaMoeda } from './moeda/moeda'
import { rotas } from './rotas'
import { ProvedorDaSessao, SESSAO_ANONIMA } from './sessao/sessao'

// Criados uma vez, fora da renderização: o roteador observa a URL do navegador
const roteador = createBrowserRouter(rotas)

export function App() {
  const [clienteDeConsultas] = useState<QueryClient>(criarClienteDeConsultas)
  return (
    <QueryClientProvider client={clienteDeConsultas}>
      {/* a 2.6 troca o SESSAO_ANONIMA pela sessão de verdade */}
      <ProvedorDaSessao controle={SESSAO_ANONIMA}>
        <ProvedorDaMoeda>
          <RouterProvider router={roteador} />
        </ProvedorDaMoeda>
      </ProvedorDaSessao>
    </QueryClientProvider>
  )
}
