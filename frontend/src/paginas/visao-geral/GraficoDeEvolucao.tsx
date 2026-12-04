import { keepPreviousData } from '@tanstack/react-query'
import { useId, useMemo, useState } from 'react'

import { useObterEvolucao } from '../../api/gerado/criptovision'
import type { EvolucaoDoPatrimonio, ObterEvolucaoPeriodo } from '../../api/gerado/modelos'
import { ControleSegmentado } from '../../componentes/ControleSegmentado'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { Decimal } from '../../formatacao/decimal'
import { formatarMoeda, formatarNumero, type MoedaDeExibicao } from '../../formatacao/formatacao'
import { formatarDataEHora, formatarDiaDoInstante } from '../../formatacao/tempo'
import { DadosDoGrafico } from '../../graficos/DadosDoGrafico'
import { GraficoDeArea } from '../../graficos/GraficoDeArea'
import { useMoeda } from '../../moeda/moeda'
import { extremos, serieDoPatrimonio } from '../../carteira/carteira'
import estilos from './VisaoGeral.module.css'

const PERIODOS: readonly { valor: ObterEvolucaoPeriodo; rotulo: string; descricao: string }[] = [
  { valor: '24H', rotulo: '24H', descricao: 'nas últimas 24 horas' },
  { valor: '7D', rotulo: '7D', descricao: 'nos últimos 7 dias' },
  { valor: '30D', rotulo: '30D', descricao: 'nos últimos 30 dias' },
  { valor: '1A', rotulo: '1A', descricao: 'no último ano' },
  { valor: 'TUDO', rotulo: 'Tudo', descricao: 'desde a primeira transação' },
]

// 24H e 7D têm um ponto por hora; os outros, um por dia
function porHora(periodo: ObterEvolucaoPeriodo): boolean {
  return periodo === '24H' || periodo === '7D'
}

// A API manda os valores em USDT (pedido em USD) ou já em BRL, cada ponto pela
// PTAX da data dele: o que vale é a moeda da resposta, não a do seletor (que
// pode ter mudado enquanto a resposta não chega)
function moedaDaResposta(evolucao: EvolucaoDoPatrimonio): MoedaDeExibicao {
  return evolucao.moeda === 'BRL' ? 'BRL' : 'USD'
}

// eixo dos valores: sem símbolo, que se repetiria em cada marca
function formatarEixo(valor: number): string {
  return formatarNumero(new Decimal(valor), 2)
}

function descricaoDoGrafico(evolucao: EvolucaoDoPatrimonio, periodo: string): string {
  const valores = (evolucao.pontos ?? []).flatMap((ponto) => (ponto.valor === undefined ? [] : [ponto.valor]))
  const extremo = extremos(valores)
  if (!extremo) return `Evolução do patrimônio ${periodo}: sem pontos.`
  const moeda = moedaDaResposta(evolucao)
  const formatar = (valor: Decimal) => formatarMoeda(valor, moeda)
  return (
    `Evolução do patrimônio ${periodo}: de ${formatar(extremo.primeiro)} a ${formatar(extremo.ultimo)} agora; ` +
    `mínimo de ${formatar(extremo.minimo)} e máximo de ${formatar(extremo.maximo)}.`
  )
}

// Gráfico de evolução do patrimônio (2.4e), com os períodos 24H a Tudo, na
// moeda exibida. A comparação com CDI, Ibovespa e BTC e o retorno (TWR) chegam
// na 3.1.
export function GraficoDeEvolucao() {
  const idDoTitulo = useId()
  const { moeda } = useMoeda()
  const [periodo, setPeriodo] = useState<ObterEvolucaoPeriodo>('30D')
  const consulta = useObterEvolucao(
    { periodo, moeda },
    // ao trocar o período, o gráfico anterior fica até o novo chegar
    { query: { staleTime: 60_000, placeholderData: keepPreviousData } },
  )
  const evolucao = consulta.data
  const pontos = useMemo(() => serieDoPatrimonio(evolucao?.pontos ?? []), [evolucao])
  // enquanto o período novo não chega, o gráfico mostrado é o do anterior
  const periodoMostrado = evolucao?.periodo ?? periodo
  const descricaoDoPeriodo = PERIODOS.find((opcao) => opcao.valor === periodoMostrado)?.descricao ?? ''

  return (
    <section className={estilos.evolucao} aria-labelledby={idDoTitulo} aria-busy={consulta.isFetching}>
      <div className={estilos.cabecalhoDaEvolucao}>
        <h2 id={idDoTitulo} className={estilos.tituloDaEvolucao}>
          Evolução do patrimônio
        </h2>
        <ControleSegmentado
          rotulo="Período"
          variante="chips"
          opcoes={PERIODOS}
          valor={periodo}
          aoMudar={setPeriodo}
        />
      </div>
      {consulta.isPending ? (
        <Esqueleto altura="180px" />
      ) : consulta.isError ? (
        <EstadoDeErro
          erro={consulta.error}
          titulo="Não foi possível carregar o gráfico"
          aoTentarDeNovo={() => void consulta.refetch()}
        />
      ) : pontos.length === 0 ? (
        <p className={estilos.semPontos}>Ainda não há pontos neste período.</p>
      ) : (
        <>
          <GraficoDeArea
            pontos={pontos}
            descricao={descricaoDoGrafico(consulta.data, descricaoDoPeriodo)}
            comHora={porHora(periodoMostrado)}
            formatarValor={formatarEixo}
            className={estilos.graficoDaEvolucao}
          />
          <NotasDaEvolucao evolucao={consulta.data} />
        </>
      )}
    </section>
  )
}

function NotasDaEvolucao({ evolucao }: { evolucao: EvolucaoDoPatrimonio }) {
  const moeda = moedaDaResposta(evolucao)
  const pontosDaApi = evolucao.pontos ?? []
  const algumEstimado = pontosDaApi.some((ponto) => ponto.estimado === true)
  const comHora = porHora(evolucao.periodo ?? 'TUDO')
  const ultimo = pontosDaApi.length - 1

  const linhas = pontosDaApi.map((ponto, indice) => {
    const instante = ponto.instante ?? ''
    const quando =
      indice === ultimo ? 'Agora' : comHora ? formatarDataEHora(instante) : formatarDiaDoInstante(instante)
    return [
      quando,
      formatarMoeda(ponto.valor ?? '0', moeda),
      formatarMoeda(ponto.custo ?? '0', moeda),
      ponto.estimado === true ? 'Estimado' : '',
    ]
  })

  return (
    <div className={estilos.notas}>
      {algumEstimado ? (
        <p className={estilos.nota}>
          Há pontos estimados: num momento sem preço de mercado do ativo, ele entra pelo preço da sua última
          transação nele (nunca como zero).
        </p>
      ) : null}
      {moeda === 'BRL' ? (
        <p className={estilos.nota}>Em reais, cada ponto usa a PTAX de venda do dia dele.</p>
      ) : null}
      <DadosDoGrafico
        rotulo="Ver os dados do gráfico"
        legenda="Evolução do patrimônio: valor e custo das posições em cada momento"
        colunas={[
          { titulo: comHora ? 'Momento' : 'Dia' },
          { titulo: 'Valor', numerica: true },
          { titulo: 'Custo', numerica: true },
          { titulo: 'Observação' },
        ]}
        linhas={linhas}
      />
    </div>
  )
}
