import { Link } from 'react-router'

import botoes from '../componentes/botoes.module.css'
import estilos from './Pagina.module.css'

export function PaginaNaoEncontrada() {
  return (
    <main className={estilos.avulsa}>
      <title>Página não encontrada · CriptoVision</title>
      <h1 className={estilos.titulo}>Página não encontrada</h1>
      <p>O endereço não existe ou mudou.</p>
      <p>
        <Link to="/" className={botoes.secundario}>
          Ir para a visão geral
        </Link>
      </p>
    </main>
  )
}
