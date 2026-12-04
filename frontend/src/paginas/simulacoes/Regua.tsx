import { classes } from '../../componentes/classes'
import type { MarcaPosicionada } from './simulacoes'
import estilos from './Simulacoes.module.css'

interface Propriedades {
  readonly marcas: readonly MarcaPosicionada[]
  // o que a régua mostra, em texto, para o leitor de tela
  readonly descricao: string
}

// Régua do resultado (DESIGN.md, Simulações): o preço médio, o de hoje e o
// simulado numa linha, nas posições proporcionais aos valores. É só um
// desenho: os valores estão no texto da tela, e o leitor de tela lê a
// descrição. A posição vai no style, pelo CSSOM do React, que a CSP permite
export function Regua({ marcas, descricao }: Propriedades) {
  return (
    <div className={estilos.regua} role="img" aria-label={descricao}>
      <div className={estilos.linhaDaRegua} />
      {marcas.map((marca) => (
        <div
          key={marca.rotulo}
          className={classes(estilos.marca, marca.rotuloAcima && estilos.marcaAcima)}
          style={{ left: `${marca.posicao.toFixed(1)}%` }}
        >
          <span
            className={classes(
              estilos.ponto,
              marca.tom === 'apagado' && estilos.pontoApagado,
              marca.tom === 'destaque' && estilos.pontoEmDestaque,
            )}
          />
          <span className={estilos.rotuloDaMarca}>{marca.rotulo}</span>
        </div>
      ))}
    </div>
  )
}
