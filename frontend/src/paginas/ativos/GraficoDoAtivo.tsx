import { useMemo } from 'react'

import { mensagemDoErro } from '../../api/erros'
import { useObterVelas } from '../../api/gerado/criptovision'
import type { Vela } from '../../api/gerado/modelos'
import { MOEDA_SEM_VELAS, velasDoGrafico } from '../../carteira/carteira'
import botoes from '../../componentes/botoes.module.css'
import { ControleSegmentado } from '../../componentes/ControleSegmentado'
import { Esqueleto } from '../../componentes/Esqueleto'
import { Decimal } from '../../formatacao/decimal'
import { formatarPreco } from '../../formatacao/formatacao'
import { formatarDataEHora, formatarDiaDoInstante, formatarHorario } from '../../formatacao/tempo'
import { DadosDoGrafico } from '../../graficos/DadosDoGrafico'
import { GraficoDeVelas } from '../../graficos/GraficoDeVelas'
import estilos from './Ativos.module.css'
import {
  descricaoDoGrafico,
  formatarPrecoDoEixo,
  INTERVALOS,
  QUANTIDADE_DE_VELAS,
  type IntervaloDasVelas,
} from './ativos'

// as velas de um dia ou mais estão no dia UTC da Binance (decisão AK)
const DIA_UTC = 'UTC'

function emDolar(valor: string | undefined): string {
  return formatarPreco(valor ?? '0', 'USD')
}

function inicioDaVela(vela: Vela, intervalo: IntervaloDasVelas): string {
  if (!vela.abertaEm) return ''
  return intervalo.comHora ? formatarDataEHora(vela.abertaEm) : formatarDiaDoInstante(vela.abertaEm, DIA_UTC)
}

interface Propriedades {
  readonly ticker: string
  readonly intervalo: IntervaloDasVelas
  readonly aoMudarIntervalo: (intervalo: IntervaloDasVelas) => void
  // o preço médio do usuário em USDT; nulo sem posição aberta
  readonly precoMedio: string | null
}

// Velas do par do ativo contra o USDT, de 15 minutos a 1 mês, com a linha
// tracejada do preço médio. Preços em dólar, como o par na Binance.
export function GraficoDoAtivo({ ticker, intervalo, aoMudarIntervalo, precoMedio }: Propriedades) {
  const par = `${ticker}/USDT`
  const temVelas = ticker !== MOEDA_SEM_VELAS
  const consulta = useObterVelas(
    ticker,
    { intervalo: intervalo.valor, limite: QUANTIDADE_DE_VELAS },
    { query: { enabled: temVelas, staleTime: intervalo.validadeMs, refetchInterval: intervalo.validadeMs } },
  )
  const velas = useMemo(
    () => velasDoGrafico(consulta.data?.velas ?? [], intervalo.comHora),
    [consulta.data, intervalo.comHora],
  )
  const detalhes = useMemo(
    () => ({
      comHora: intervalo.comHora,
      formatarPreco: formatarPrecoDoEixo,
      precoMedio: precoMedio === null ? null : new Decimal(precoMedio).toNumber(),
    }),
    [intervalo.comHora, precoMedio],
  )

  if (!temVelas) {
    return (
      <p className={estilos.semGrafico}>
        O USDT é a moeda de referência da carteira: vale sempre US$ 1 e não tem gráfico.
      </p>
    )
  }

  let corpo
  if (consulta.isPending) {
    corpo = <Esqueleto altura="300px" />
  } else if (consulta.isError) {
    corpo = (
      <div className={estilos.erroDoGrafico} role="alert">
        <p>Velas indisponíveis. {mensagemDoErro(consulta.error)}</p>
        <button type="button" className={botoes.secundario} onClick={() => void consulta.refetch()}>
          Tentar de novo
        </button>
      </div>
    )
  } else {
    const lista = consulta.data.velas ?? []
    corpo = (
      <>
        <GraficoDeVelas
          velas={velas}
          descricao={descricaoDoGrafico(par, intervalo, lista, precoMedio)}
          className={estilos.grafico}
          detalhes={detalhes}
        />
        {consulta.data.desatualizadas === true && consulta.data.obtidasEm ? (
          <p className={estilos.nota}>
            Binance indisponível: velas da consulta das {formatarHorario(consulta.data.obtidasEm)}.
          </p>
        ) : null}
        <p className={estilos.nota}>
          Preços do par {par}, em dólar.{' '}
          {intervalo.comHora ? 'Horários no fuso do seu aparelho.' : 'As velas seguem o dia UTC, como na Binance.'}
        </p>
        <DadosDoGrafico
          rotulo="Ver as velas"
          legenda={`${intervalo.nome} de ${par}, em dólar`}
          colunas={[
            { titulo: intervalo.comHora ? 'Início' : 'Início (UTC)' },
            { titulo: 'Abertura', numerica: true },
            { titulo: 'Máxima', numerica: true },
            { titulo: 'Mínima', numerica: true },
            { titulo: 'Fechamento', numerica: true },
          ]}
          linhas={lista.map((vela) => [
            inicioDaVela(vela, intervalo),
            emDolar(vela.abertura),
            emDolar(vela.maxima),
            emDolar(vela.minima),
            emDolar(vela.fechamento),
          ])}
        />
      </>
    )
  }

  return (
    <div className={estilos.areaDoGrafico} aria-busy={consulta.isFetching}>
      <ControleSegmentado
        rotulo="Intervalo das velas"
        variante="chips"
        opcoes={INTERVALOS.map((opcao) => ({ valor: opcao.valor, rotulo: opcao.rotulo }))}
        valor={intervalo.valor}
        aoMudar={(valor) => {
          const escolhido = INTERVALOS.find((opcao) => opcao.valor === valor)
          if (escolhido) aoMudarIntervalo(escolhido)
        }}
      />
      {corpo}
    </div>
  )
}
