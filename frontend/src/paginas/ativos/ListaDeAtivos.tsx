import { useId } from 'react'
import { Link } from 'react-router'

import type { PosicaoDaCarteira, PosicaoEncerrada } from '../../api/gerado/modelos'
import { alocacaoPercentual } from '../../carteira/carteira'
import { classes } from '../../componentes/classes'
import { classeDaTendencia } from '../../componentes/tendencia'
import { formatarPorcentagem } from '../../formatacao/formatacao'
import { ValorEmMoeda } from '../../moeda/ValorEmMoeda'
import estilos from './Ativos.module.css'
import { caminhoDoAtivo, type IntervaloDasVelas, type ItensDaLista } from './ativos'

interface Selecao {
  // o ativo cujo detalhe está na tela
  readonly ticker: string | null
  // se ele está na URL (/ativos/BTC) ou é o padrão de /ativos: só o da URL é a
  // "página atual" para o leitor de tela
  readonly naRota: boolean
  readonly intervalo: IntervaloDasVelas
}

function propriedadesDoLink(ticker: string, selecao: Selecao) {
  const selecionado = ticker === selecao.ticker
  return {
    to: caminhoDoAtivo(ticker, selecao.intervalo),
    className: estilos.itemDaLista,
    'data-selecionado': selecionado ? 'sim' : undefined,
    'aria-current': selecionado && selecao.naRota ? ('page' as const) : undefined,
  }
}

function ItemAberto({
  ativo,
  valorTotal,
  selecao,
}: {
  ativo: PosicaoDaCarteira
  valorTotal: string | undefined
  selecao: Selecao
}) {
  const ticker = ativo.ticker ?? ''
  const alocacao = alocacaoPercentual(ativo, valorTotal)
  const variacao = ativo.variacao24hPercentual ?? null
  return (
    <li>
      <Link {...propriedadesDoLink(ticker, selecao)}>
        <span className={estilos.ladoEsquerdo}>
          <span className={estilos.tickerDaLista}>{ticker}</span>
          <span className={estilos.apoio}>
            {alocacao === null ? 'sem cotação' : `${formatarPorcentagem(alocacao)} da carteira`}
          </span>
        </span>
        <span className={estilos.ladoDireito}>
          {ativo.valorAtual ? <ValorEmMoeda valorEmDolar={ativo.valorAtual} /> : null}
          {variacao === null ? null : (
            <span className={classes('numero', estilos.variacaoDaLista, classeDaTendencia(variacao))}>
              {formatarPorcentagem(variacao, { sinal: true })}
              <span className="somente-leitor"> em 24 horas</span>
            </span>
          )}
        </span>
      </Link>
    </li>
  )
}

function ItemEncerrado({ ativo, selecao }: { ativo: PosicaoEncerrada; selecao: Selecao }) {
  const ticker = ativo.ticker ?? ''
  const realizado = ativo.pnlRealizado ?? '0'
  return (
    <li>
      <Link {...propriedadesDoLink(ticker, selecao)}>
        <span className={estilos.ladoEsquerdo}>
          <span className={estilos.tickerDaLista}>{ticker}</span>
          <span className={estilos.apoio}>vendido por inteiro</span>
        </span>
        <span className={estilos.ladoDireito}>
          <span className={classes(estilos.variacaoDaLista, classeDaTendencia(realizado))}>
            <span className="somente-leitor">PNL realizado: </span>
            <ValorEmMoeda valorEmDolar={realizado} sinal />
          </span>
        </span>
      </Link>
    </li>
  )
}

interface Propriedades {
  readonly itens: ItensDaLista
  readonly valorTotal: string | undefined
  readonly selecao: Selecao
}

// Lista lateral (DESIGN.md, Ativos): as posições abertas, do maior valor para
// o menor, com a fatia da carteira e a variação de 24 horas; depois, os ativos
// já vendidos por inteiro, com o lucro realizado. Cada item abre o detalhe.
export function ListaDeAtivos({ itens, valorTotal, selecao }: Propriedades) {
  const idDoTitulo = useId()
  const idDosEncerrados = useId()
  const quantidade = itens.abertos.length
  return (
    <nav className={estilos.lista} aria-labelledby={idDoTitulo}>
      <div className={estilos.cabecalhoDaLista}>
        <h2 id={idDoTitulo} className={estilos.tituloDaLista}>
          {quantidade === 1 ? '1 ativo' : `${String(quantidade)} ativos`}
        </h2>
        {quantidade > 0 ? <span className={estilos.apoio}>por valor</span> : null}
      </div>
      {quantidade === 0 ? (
        <p className={estilos.semItens}>Nenhuma posição aberta.</p>
      ) : (
        <ul className={estilos.itens}>
          {itens.abertos.map((ativo) => (
            <ItemAberto key={ativo.ticker} ativo={ativo} valorTotal={valorTotal} selecao={selecao} />
          ))}
        </ul>
      )}
      {itens.encerrados.length > 0 ? (
        <>
          <h3 id={idDosEncerrados} className={estilos.subtituloDaLista}>
            Encerrados
          </h3>
          <ul className={estilos.itens} aria-labelledby={idDosEncerrados}>
            {itens.encerrados.map((ativo) => (
              <ItemEncerrado key={ativo.ticker} ativo={ativo} selecao={selecao} />
            ))}
          </ul>
        </>
      ) : null}
    </nav>
  )
}
