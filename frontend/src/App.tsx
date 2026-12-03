import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'

import { criarClienteDeConsultas } from './api/cliente-de-consultas'
import { usarAutenticacao } from './api/cliente-http'
import { ProvedorDaMoeda } from './moeda/moeda'
import { rotas } from './rotas'
import { criarGerenciadorDaSessao } from './sessao/gerenciador'
import { ProvedorDoGerenciador } from './sessao/sessao'

// Criados uma vez, fora da renderização. O cache das consultas é limpo quando a
// sessão acaba ou troca de conta, e a sessão entrega o token às chamadas da API.
// A verificação pelo cookie começa já, antes da primeira tela.
const clienteDeConsultas = criarClienteDeConsultas()
const gerenciadorDaSessao = criarGerenciadorDaSessao({
  aoTrocarDeConta: () => {
    clienteDeConsultas.clear()
  },
})
usarAutenticacao(gerenciadorDaSessao)
void gerenciadorDaSessao.iniciar()

// o roteador observa a URL do navegador
const roteador = createBrowserRouter(rotas)

export function App() {
  return (
    <QueryClientProvider client={clienteDeConsultas}>
      <ProvedorDoGerenciador gerenciador={gerenciadorDaSessao}>
        <ProvedorDaMoeda>
          <RouterProvider router={roteador} />
        </ProvedorDaMoeda>
      </ProvedorDoGerenciador>
    </QueryClientProvider>
  )
}
