import { NavLink } from 'react-router'

import { classes } from '../componentes/classes'
import { IconeAdicionar, IconeAtivos, IconeInicio, IconeMaisOpcoes, IconeSimular } from '../componentes/Icones'
import estilos from './BarraInferior.module.css'
import { CAMINHO_NOVA_TRANSACAO } from './itens-de-navegacao'

export function BarraInferior() {
  return (
    <nav className={estilos.barra} aria-label="Navegação principal">
      <ul>
        <li>
          <NavLink to="/" end className={classes(estilos.item)}>
            <IconeInicio />
            Início
          </NavLink>
        </li>
        <li>
          <NavLink to="/ativos" className={classes(estilos.item)}>
            <IconeAtivos />
            Ativos
          </NavLink>
        </li>
        <li>
          <NavLink to={CAMINHO_NOVA_TRANSACAO} className={classes(estilos.novaTransacao)} aria-label="Nova transação">
            <IconeAdicionar tamanho={20} />
          </NavLink>
        </li>
        <li>
          <NavLink to="/simulacoes" className={classes(estilos.item)}>
            <IconeSimular />
            Simular
          </NavLink>
        </li>
        <li>
          <NavLink to="/mais" className={classes(estilos.item)}>
            <IconeMaisOpcoes />
            Mais
          </NavLink>
        </li>
      </ul>
    </nav>
  )
}
