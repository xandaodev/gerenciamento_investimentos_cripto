import { useState, type ComponentProps } from 'react'

import botoes from '../componentes/botoes.module.css'
import { classes } from '../componentes/classes'
import { CampoDeTexto } from './CampoDeTexto'
import estilos from './CampoDeTexto.module.css'

type Propriedades = Omit<ComponentProps<typeof CampoDeTexto>, 'type' | 'acao' | 'numerico'>

// Senha com o botão "Mostrar": sem ele, no celular, um erro de digitação só
// aparece quando o login falha. O nome acessível é sempre "Mostrar senha" e o
// estado vai no aria-pressed, como pede o DESIGN.md §8 para toggles
export function CampoDeSenha(propriedades: Propriedades) {
  const [visivel, setVisivel] = useState(false)
  return (
    <CampoDeTexto
      {...propriedades}
      type={visivel ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      acao={(idDaEntrada) => (
        <button
          type="button"
          className={classes(botoes.secundario, estilos.mostrar)}
          aria-label="Mostrar senha"
          aria-pressed={visivel}
          aria-controls={idDaEntrada}
          onClick={() => {
            setVisivel((estava) => !estava)
          }}
        >
          Mostrar
        </button>
      )}
    />
  )
}
