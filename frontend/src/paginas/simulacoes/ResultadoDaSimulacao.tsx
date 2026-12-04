import { useId, type ReactNode } from 'react'

import { classes } from '../../componentes/classes'
import { Decimal } from '../../formatacao/decimal'
import { formatarMoeda } from '../../formatacao/formatacao'
import { converterDeDolar, useCambio } from '../../moeda/conversao'
import type { MarcaPosicionada } from './simulacoes'
import { Regua } from './Regua'
import estilos from './Simulacoes.module.css'

export function Metrica({ rotulo, children }: { readonly rotulo: string; readonly children: ReactNode }) {
  return (
    <div className={estilos.metrica}>
      <dt>{rotulo}</dt>
      <dd className="numero">{children}</dd>
    </div>
  )
}

// Um traço para quem vê, o motivo para o leitor de tela
export function Traco({ motivo }: { readonly motivo: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="somente-leitor">{motivo}</span>
    </>
  )
}

// O resultado também em reais, pela PTAX de venda do boletim mais recente (a
// mesma conversão da Visão geral). Nulo sem a PTAX: nunca uma taxa inventada
export function useEmReais(): (valorEmDolar: Decimal, opcoes?: { sinal?: boolean }) => string | null {
  const { data: cambio } = useCambio()
  return (valor, opcoes = {}) => {
    const convertido = converterDeDolar(valor, 'BRL', cambio?.venda)
    return convertido === null ? null : formatarMoeda(convertido, 'BRL', opcoes)
  }
}

export interface ValorPrincipal {
  readonly texto: string
  // a cor de alta ou de baixa (tendencia.module.css); o sinal já está no texto
  readonly classe?: string | undefined
}

interface Propriedades {
  // o que está sendo simulado, antes do valor ("Se o BTC chegar a…")
  readonly frase: string
  readonly principal: ValorPrincipal
  // a linha embaixo do valor (em reais, a variação)
  readonly apoio?: string | undefined
  readonly regua?: { readonly marcas: readonly MarcaPosicionada[]; readonly descricao: string } | undefined
  // as métricas (<Metrica>), em 2 × 2
  readonly metricas?: ReactNode
}

// O card do resultado (DESIGN.md, Simulações): a frase e o valor em destaque,
// a régua e as métricas. Sem aria-live: o cálculo muda a cada tecla, e o
// leitor de tela repetiria tudo; o resultado vem logo depois dos campos
export function ResultadoDaSimulacao({ frase, principal, apoio, regua, metricas }: Propriedades) {
  return (
    <CardDoResultado>
      <div className={estilos.destaque}>
        <p className={estilos.frase}>{frase}</p>
        <p className={classes('numero', estilos.valorPrincipal, principal.classe)}>{principal.texto}</p>
        {apoio === undefined ? null : <p className={classes('numero', estilos.apoioDoValor, principal.classe)}>{apoio}</p>}
      </div>
      {regua === undefined ? null : <Regua marcas={regua.marcas} descricao={regua.descricao} />}
      {metricas === undefined ? null : <dl className={estilos.metricas}>{metricas}</dl>}
    </CardDoResultado>
  )
}

// O card sem resultado: o motivo (um campo a corrigir, a falta de cotação)
export function SemResultado({ motivo }: { readonly motivo: string }) {
  return (
    <CardDoResultado>
      <p className={estilos.semResultado}>{motivo}</p>
    </CardDoResultado>
  )
}

function CardDoResultado({ children }: { readonly children: ReactNode }) {
  const idDoTitulo = useId()
  return (
    <section className={classes(estilos.card, estilos.resultado)} aria-labelledby={idDoTitulo}>
      <h2 id={idDoTitulo} className={estilos.etapa}>
        Resultado
      </h2>
      {children}
    </section>
  )
}
