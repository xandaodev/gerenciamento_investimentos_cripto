import { isRouteErrorResponse, useRouteError } from 'react-router'

import botoes from '../componentes/botoes.module.css'
import estilos from './Pagina.module.css'

// Erro inesperado ao montar uma tela (errorElement da rota raiz). Não mostra
// detalhes técnicos: eles vão para o console, para quem estiver depurando.
export function PaginaDeErro() {
  const erro = useRouteError()
  console.error(erro)
  const naoEncontrada = isRouteErrorResponse(erro) && erro.status === 404

  return (
    <main className={estilos.avulsa}>
      <title>Erro · CriptoVision</title>
      <h1 className={estilos.titulo}>{naoEncontrada ? 'Página não encontrada' : 'Algo deu errado'}</h1>
      <p>{naoEncontrada ? 'O endereço não existe ou mudou.' : 'Recarregue a página. Se continuar, tente mais tarde.'}</p>
      <p>
        <a href="/" className={botoes.secundario}>
          Voltar ao início
        </a>
      </p>
    </main>
  )
}
