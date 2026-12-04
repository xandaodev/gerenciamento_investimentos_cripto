import type { RouteObject } from 'react-router'

import { LayoutPrivado } from './layout/LayoutPrivado'
import { PaginaAtivos } from './paginas/ativos/PaginaAtivos'
import { PaginaDeCadastro } from './paginas/acesso/PaginaDeCadastro'
import { PaginaDeEntrar } from './paginas/acesso/PaginaDeEntrar'
import { PaginaDeErro } from './paginas/PaginaDeErro'
import { PaginaEmConstrucao } from './paginas/PaginaEmConstrucao'
import { PaginaMais } from './paginas/PaginaMais'
import { PaginaNaoEncontrada } from './paginas/PaginaNaoEncontrada'
import { PaginaNovaTransacao } from './paginas/nova-transacao/PaginaNovaTransacao'
import { PaginaEditarTransacao } from './paginas/transacoes/PaginaEditarTransacao'
import { PaginaTransacoes } from './paginas/transacoes/PaginaTransacoes'
import { PaginaVisaoGeral } from './paginas/visao-geral/PaginaVisaoGeral'
import { RotaPrivada } from './sessao/RotaPrivada'

// Todas as rotas do app (react-router em modo biblioteca, decisão AM). Ficam
// numa lista para os testes montarem o mesmo app num createMemoryRouter.
export const rotas: RouteObject[] = [
  {
    errorElement: <PaginaDeErro />,
    children: [
      { path: '/entrar', element: <PaginaDeEntrar /> },
      { path: '/cadastro', element: <PaginaDeCadastro /> },
      {
        element: <RotaPrivada />,
        children: [
          {
            element: <LayoutPrivado />,
            children: [
              { index: true, element: <PaginaVisaoGeral /> },
              { path: 'ativos', element: <PaginaAtivos /> },
              { path: 'ativos/:ticker', element: <PaginaAtivos /> },
              {
                path: 'transacoes',
                element: <PaginaTransacoes />,
                // a edição abre num diálogo sobre a lista, que fica montada atrás
                children: [{ path: ':id/editar', element: <PaginaEditarTransacao /> }],
              },
              { path: 'transacoes/nova', element: <PaginaNovaTransacao /> },
              { path: 'simulacoes', element: <PaginaEmConstrucao titulo="Simulações" etapa="2.10" /> },
              { path: 'mais', element: <PaginaMais /> },
            ],
          },
        ],
      },
      { path: '*', element: <PaginaNaoEncontrada /> },
    ],
  },
]
