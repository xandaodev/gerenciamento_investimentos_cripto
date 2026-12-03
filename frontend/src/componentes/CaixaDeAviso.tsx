import type { ReactNode } from 'react'

import estilos from './CaixaDeAviso.module.css'

// Caixa de aviso (DESIGN.md §4): warning sobre warning-bg. Sem role="alert":
// os avisos desta caixa acompanham dados que se atualizam sozinhos, e o leitor
// de tela os repetiria a cada atualização.
export function CaixaDeAviso({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <section className={estilos.aviso} aria-label={titulo}>
      <h2 className={estilos.titulo}>{titulo}</h2>
      {children ? <div className={estilos.texto}>{children}</div> : null}
    </section>
  )
}
