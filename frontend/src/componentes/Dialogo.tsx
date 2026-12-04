import { useEffect, useId, useRef, type ReactNode } from 'react'

import botoes from './botoes.module.css'
import { classes } from './classes'
import estilos from './Dialogo.module.css'
import { IconeFechar } from './Icones'

interface Propriedades {
  readonly titulo: string
  // chamado pelo X e pelo Esc; quem abriu o diálogo decide para onde ir
  readonly aoFechar: () => void
  readonly children: ReactNode
}

// Diálogo modal com o <dialog> nativo e showModal() (decisão AN): o navegador
// põe o diálogo na camada de cima, deixa o resto da página inerte, prende o
// foco dentro dele e o devolve ao fechar. Abre ao montar e fecha ao desmontar.
// No celular ocupa a tela inteira; no desktop é um painel no centro.
export function Dialogo({ titulo, aoFechar, children }: Propriedades) {
  const referencia = useRef<HTMLDialogElement>(null)
  const idDoTitulo = useId()
  // o aoFechar mais recente, sem reabrir o diálogo a cada render
  const fechar = useRef(aoFechar)
  useEffect(() => {
    fechar.current = aoFechar
  }, [aoFechar])

  useEffect(() => {
    const dialogo = referencia.current
    if (dialogo === null) return
    if (!dialogo.open) dialogo.showModal()
    return () => {
      if (dialogo.open) dialogo.close()
    }
  }, [])

  return (
    <dialog
      ref={referencia}
      className={estilos.dialogo}
      aria-labelledby={idDoTitulo}
      onCancel={(evento) => {
        // o Esc: quem fecha é a tela, que desmonta o diálogo
        evento.preventDefault()
        fechar.current()
      }}
    >
      <div className={estilos.topo}>
        <button
          type="button"
          className={classes(botoes.icone, estilos.fechar)}
          aria-label="Fechar"
          onClick={() => {
            fechar.current()
          }}
        >
          <IconeFechar />
        </button>
        <h1 id={idDoTitulo} className={estilos.titulo}>
          {titulo}
        </h1>
      </div>
      <div className={estilos.conteudo}>{children}</div>
    </dialog>
  )
}
