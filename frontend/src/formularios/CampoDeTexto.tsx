import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'

import { classes } from '../componentes/classes'
import estilos from './CampoDeTexto.module.css'

interface Propriedades extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'> {
  readonly rotulo: string
  readonly erro?: string | undefined
  readonly dica?: string | undefined
  // valores em mono, como pede o DESIGN.md para inputs numéricos
  readonly numerico?: boolean
  // um botão ao lado da entrada (o "Mostrar" do CampoDeSenha), que recebe o id
  // da entrada para o aria-controls
  readonly acao?: (idDaEntrada: string) => ReactNode
  readonly ref?: Ref<HTMLInputElement>
}

// Campo com <label> de verdade, erro ligado por aria-describedby e
// aria-invalid. Recebe direto o retorno do register() do react-hook-form.
export function CampoDeTexto({ rotulo, erro, dica, numerico = false, acao, ref, ...entrada }: Propriedades) {
  const id = useId()
  const idDaDica = `${id}-dica`
  const idDoErro = `${id}-erro`
  const descricoes = [dica ? idDaDica : null, erro ? idDoErro : null].filter(Boolean).join(' ')

  const campo = (
    <input
      {...entrada}
      ref={ref}
      id={id}
      className={classes(estilos.entrada, numerico && estilos.numerica)}
      aria-invalid={erro ? true : undefined}
      aria-describedby={descricoes || undefined}
    />
  )

  return (
    <div className={estilos.campo}>
      <label htmlFor={id} className={estilos.rotulo}>
        {rotulo}
      </label>
      {acao ? (
        <div className={estilos.comAcao}>
          {campo}
          {acao(id)}
        </div>
      ) : (
        campo
      )}
      {dica ? (
        <p id={idDaDica} className={estilos.dica}>
          {dica}
        </p>
      ) : null}
      {erro ? (
        <p id={idDoErro} className={estilos.erro}>
          {erro}
        </p>
      ) : null}
    </div>
  )
}
