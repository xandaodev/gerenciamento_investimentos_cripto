import { useId, useMemo } from 'react'

import { useObterVelas } from '../../api/gerado/criptovision'
import type { PosicaoDaCarteira, VelasDoAtivo } from '../../api/gerado/modelos'
import { Esqueleto } from '../../componentes/Esqueleto'
import { classes } from '../../componentes/classes'
import { classeDaTendencia } from '../../componentes/tendencia'
import { mensagemDoErro } from '../../api/erros'
import { formatarPorcentagem, formatarPreco } from '../../formatacao/formatacao'
import { formatarDiaDoInstante, formatarHorario } from '../../formatacao/tempo'
import { DadosDoGrafico } from '../../graficos/DadosDoGrafico'
import { GraficoDeVelas } from '../../graficos/GraficoDeVelas'
import { ValorEmMoeda } from '../../moeda/ValorEmMoeda'
import botoes from '../../componentes/botoes.module.css'
import { extremos, velasDoGrafico } from '../../carteira/carteira'
import estilos from './VisaoGeral.module.css'

// Velas diárias dos últimos 40 dias (a 3.2 deixa escolher o par e o intervalo)
const INTERVALO = '1d'
const QUANTIDADE_DE_VELAS = 40
// a vela diária muda pouco: o backend guarda 5 minutos, o front acompanha
const VALIDADE_MS = 5 * 60_000
const DIA_UTC = 'UTC'

function emDolar(valor: string): string {
  return formatarPreco(valor, 'USD')
}

function descricaoDasVelas(par: string, velas: VelasDoAtivo): string {
  const lista = velas.velas ?? []
  const fechamentos = lista.flatMap((vela) => (vela.fechamento === undefined ? [] : [vela.fechamento]))
  const maximas = lista.flatMap((vela) => (vela.maxima === undefined ? [] : [vela.maxima]))
  const minimas = lista.flatMap((vela) => (vela.minima === undefined ? [] : [vela.minima]))
  const fechamento = extremos(fechamentos)
  const maxima = extremos(maximas)
  const minima = extremos(minimas)
  if (!fechamento || !maxima || !minima) return `Velas diárias de ${par}: sem velas.`
  return (
    `Velas diárias de ${par} nos últimos ${String(lista.length)} dias, em dólar: ` +
    `mínima de ${emDolar(minima.minimo.toFixed())}, máxima de ${emDolar(maxima.maximo.toFixed())}, ` +
    `último fechamento de ${emDolar(fechamento.ultimo.toFixed())}.`
  )
}

// Um mini gráfico de velas de uma posição: o par, o preço atual na moeda
// exibida, a variação de 24 horas e as velas (em USDT, o preço do par)
export function MiniVelas({ posicao }: { posicao: PosicaoDaCarteira }) {
  const idDoTitulo = useId()
  const ticker = posicao.ticker ?? ''
  const par = `${ticker}/USDT`
  const consulta = useObterVelas(
    ticker,
    { intervalo: INTERVALO, limite: QUANTIDADE_DE_VELAS },
    { query: { staleTime: VALIDADE_MS } },
  )
  const velas = useMemo(() => velasDoGrafico(consulta.data?.velas ?? []), [consulta.data])
  const variacao = posicao.variacao24hPercentual ?? null

  return (
    <section className={estilos.miniVelas} aria-labelledby={idDoTitulo} aria-busy={consulta.isFetching}>
      <div className={estilos.cabecalhoDasVelas}>
        <h2 id={idDoTitulo} className={estilos.par}>
          {par}
        </h2>
        <span className={estilos.intervalo} title="Velas diárias (dia UTC)">
          {INTERVALO}
        </span>
      </div>
      <p className={estilos.precoDoPar}>
        {posicao.precoAtual ? <ValorEmMoeda valorEmDolar={posicao.precoAtual} tipo="preco" /> : null}{' '}
        {variacao === null ? null : (
          <span className={classes('numero', estilos.variacaoDoPar, classeDaTendencia(variacao))}>
            {formatarPorcentagem(variacao, { sinal: true })}
            <span className="somente-leitor"> em 24 horas</span>
          </span>
        )}
      </p>
      {consulta.isPending ? (
        <Esqueleto altura="112px" />
      ) : consulta.isError ? (
        <div className={estilos.erroDasVelas} role="alert">
          <p>Velas indisponíveis. {mensagemDoErro(consulta.error)}</p>
          <button type="button" className={botoes.secundario} onClick={() => void consulta.refetch()}>
            Tentar de novo
          </button>
        </div>
      ) : (
        <>
          <GraficoDeVelas velas={velas} descricao={descricaoDasVelas(par, consulta.data)} className={estilos.graficoDasVelas} />
          {consulta.data.desatualizadas === true && consulta.data.obtidasEm ? (
            <p className={estilos.nota}>
              Binance indisponível: velas da consulta das {formatarHorario(consulta.data.obtidasEm)}.
            </p>
          ) : null}
          <DadosDoGrafico
            rotulo="Ver as velas"
            legenda={`Velas diárias de ${par}, em dólar`}
            colunas={[
              { titulo: 'Dia (UTC)' },
              { titulo: 'Abertura', numerica: true },
              { titulo: 'Máxima', numerica: true },
              { titulo: 'Mínima', numerica: true },
              { titulo: 'Fechamento', numerica: true },
            ]}
            linhas={(consulta.data.velas ?? []).map((vela) => [
              vela.abertaEm ? formatarDiaDoInstante(vela.abertaEm, DIA_UTC) : '',
              emDolar(vela.abertura ?? '0'),
              emDolar(vela.maxima ?? '0'),
              emDolar(vela.minima ?? '0'),
              emDolar(vela.fechamento ?? '0'),
            ])}
          />
        </>
      )}
    </section>
  )
}
