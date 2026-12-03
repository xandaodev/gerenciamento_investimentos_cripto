import type { ReactNode } from 'react'

import estilos from './Estado.module.css'

interface Propriedades {
  readonly titulo: string
  readonly children?: ReactNode
  // ação sugerida (ex.: o link para a primeira transação)
  readonly acao?: ReactNode
}

export function EstadoVazio({ titulo, children, acao }: Propriedades) {
  return (
    <section className={estilos.estado}>
      <h2 className={estilos.titulo}>{titulo}</h2>
      {children ? <div className={estilos.texto}>{children}</div> : null}
      {acao}
    </section>
  )
}
