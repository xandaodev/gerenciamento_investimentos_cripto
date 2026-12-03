import { Outlet } from 'react-router'

import { AtribuicaoTradingView } from '../graficos/AtribuicaoTradingView'
import { BarraInferior } from './BarraInferior'
import { Cabecalho } from './Cabecalho'
import estilos from './LayoutPrivado.module.css'

// Moldura das telas de quem está conectado: cabeçalho, conteúdo, rodapé e, no
// celular, a barra inferior
export function LayoutPrivado() {
  return (
    <>
      <a href="#conteudo" className={estilos.pularParaConteudo}>
        Pular para o conteúdo
      </a>
      <Cabecalho />
      <main id="conteudo" className={estilos.conteudo} tabIndex={-1}>
        <Outlet />
      </main>
      <footer className={estilos.rodape}>
        <AtribuicaoTradingView />
      </footer>
      <BarraInferior />
    </>
  )
}
