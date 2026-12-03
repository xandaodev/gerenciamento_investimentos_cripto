import { Link } from 'react-router'

import { useSessao } from '../sessao/sessao'
import estilos from './Pagina.module.css'

// "Mais" da barra inferior do celular: o que não cabe nos quatro atalhos
export function PaginaMais() {
  const { sair } = useSessao()
  return (
    <>
      <title>Mais · CriptoVision</title>
      <h1 className={estilos.titulo}>Mais</h1>
      <ul className={estilos.lista}>
        <li>
          <Link to="/transacoes" className={estilos.itemDaLista}>
            Transações
          </Link>
        </li>
        <li>
          <button
            type="button"
            className={estilos.itemDaLista}
            onClick={() => {
              void sair()
            }}
          >
            Sair
          </button>
        </li>
      </ul>
    </>
  )
}
