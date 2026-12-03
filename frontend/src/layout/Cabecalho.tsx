import { Link, NavLink } from 'react-router'

import botoes from '../componentes/botoes.module.css'
import { classes } from '../componentes/classes'
import { ControleSegmentado } from '../componentes/ControleSegmentado'
import { IconeAdicionar } from '../componentes/Icones'
import { useMoeda } from '../moeda/moeda'
import estilos from './Cabecalho.module.css'
import { CotacaoDoDolar } from './CotacaoDoDolar'
import { CAMINHO_NOVA_TRANSACAO, ITENS_DE_NAVEGACAO } from './itens-de-navegacao'
import { Logo } from './Logo'
import { MenuDaConta } from './MenuDaConta'

const OPCOES_DE_MOEDA = [
  { valor: 'BRL', rotulo: 'BRL' },
  { valor: 'USD', rotulo: 'USD' },
] as const

export function Cabecalho() {
  const { moeda, definirMoeda } = useMoeda()

  return (
    <header className={estilos.cabecalho}>
      <Logo />
      <nav className={estilos.navegacao} aria-label="Navegação principal">
        <ul>
          {ITENS_DE_NAVEGACAO.map((item) => (
            <li key={item.caminho}>
              <NavLink to={item.caminho} end={item.caminho === '/'} className={classes(estilos.link)}>
                {item.rotulo}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className={estilos.ferramentas}>
        <CotacaoDoDolar />
        <ControleSegmentado rotulo="Moeda de exibição" opcoes={OPCOES_DE_MOEDA} valor={moeda} aoMudar={definirMoeda} />
        <Link to={CAMINHO_NOVA_TRANSACAO} className={classes(botoes.primario, estilos.somenteDesktop)}>
          <IconeAdicionar />
          Nova transação
        </Link>
        <div className={estilos.somenteDesktop}>
          <MenuDaConta />
        </div>
      </div>
    </header>
  )
}
