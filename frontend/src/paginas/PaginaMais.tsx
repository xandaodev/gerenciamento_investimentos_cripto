import { Link } from 'react-router'

import { mensagemDoErro } from '../api/erros'
import { useSair } from '../sessao/useSair'
import estilos from './Pagina.module.css'

// "Mais" da barra inferior do celular: o que não cabe nos quatro atalhos
export function PaginaMais() {
  const { sair, saindo, erro } = useSair()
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
            disabled={saindo}
            onClick={() => {
              void sair()
            }}
          >
            {saindo ? 'Saindo…' : 'Sair'}
          </button>
        </li>
      </ul>
      {erro ? (
        <p className={estilos.erro} role="alert">
          Não foi possível sair: {mensagemDoErro(erro)}
        </p>
      ) : null}
    </>
  )
}
