import { useState } from 'react'

import { classes } from '../componentes/classes'
import estilos from './DadosDoGrafico.module.css'

export interface ColunaDosDados {
  readonly titulo: string
  // números à direita, em Mono
  readonly numerica?: boolean
}

interface Propriedades {
  // texto do botão que abre a tabela
  readonly rotulo: string
  // legenda da tabela, para o leitor de tela
  readonly legenda: string
  readonly colunas: readonly ColunaDosDados[]
  // já formatadas para leitura; a primeira célula identifica a linha
  readonly linhas: readonly (readonly string[])[]
}

// Os dados de um gráfico também em tabela (DESIGN.md §8): o canvas não é lido
// pelo leitor de tela, e quem quer o número exato de um ponto o encontra aqui.
// Fechada por padrão; a tabela só é montada quando aberta, porque a série de um
// período longo tem milhares de pontos.
export function DadosDoGrafico({ rotulo, legenda, colunas, linhas }: Propriedades) {
  const [aberta, setAberta] = useState(false)
  return (
    <details
      className={estilos.dados}
      onToggle={(evento) => {
        setAberta(evento.currentTarget.open)
      }}
    >
      <summary className={estilos.rotulo}>{rotulo}</summary>
      {aberta ? (
        <div className={estilos.rolagem}>
          <table className={estilos.tabela}>
            <caption className="somente-leitor">{legenda}</caption>
            <thead>
              <tr>
                {colunas.map((coluna) => (
                  <th key={coluna.titulo} scope="col" className={classes(coluna.numerica && estilos.numerica)}>
                    {coluna.titulo}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha, indice) => (
                <tr key={`${linha[0] ?? ''}-${String(indice)}`}>
                  {linha.map((celula, coluna) => {
                    const numerica = colunas[coluna]?.numerica ?? false
                    return coluna === 0 ? (
                      <th key={coluna} scope="row">
                        {celula}
                      </th>
                    ) : (
                      <td key={coluna} className={classes(numerica && estilos.numerica)}>
                        {celula}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </details>
  )
}
