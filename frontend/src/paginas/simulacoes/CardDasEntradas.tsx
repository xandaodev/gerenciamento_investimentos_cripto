import type { ReactNode } from 'react'

import type { PosicaoDaCarteira } from '../../api/gerado/modelos'
import { classes } from '../../componentes/classes'
import type { CamposDaSimulacao } from './simulacoes'
import estilos from './Simulacoes.module.css'

// O que cada modo recebe da página
export interface PropriedadesDoModo {
  readonly ativo: PosicaoDaCarteira
  readonly campos: CamposDaSimulacao
  readonly aoMudarCampos: (mudanca: Partial<CamposDaSimulacao>) => void
  // a escolha do ativo e a posição de hoje, no topo do card das entradas
  readonly seletor: ReactNode
}

// O card da esquerda (DESIGN.md, Simulações): o ativo e os campos do modo
export function CardDasEntradas({ seletor, children }: { readonly seletor: ReactNode; readonly children: ReactNode }) {
  return (
    <section className={classes(estilos.card, estilos.entradas)} aria-label="Dados da simulação">
      {seletor}
      {children}
    </section>
  )
}
