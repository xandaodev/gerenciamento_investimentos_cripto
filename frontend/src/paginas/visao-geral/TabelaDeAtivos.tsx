import { useId } from 'react'
import { Link } from 'react-router'

import type { PosicaoDaCarteira } from '../../api/gerado/modelos'
import { classes } from '../../componentes/classes'
import { SemCotacao } from '../../componentes/SemCotacao'
import { classeDaTendencia } from '../../componentes/tendencia'
import { formatarPorcentagem, formatarQuantidade } from '../../formatacao/formatacao'
import { ValorEmMoeda } from '../../moeda/ValorEmMoeda'
import { alocacaoPercentual, ordenarPorValor } from '../../carteira/carteira'
import estilos from './VisaoGeral.module.css'

function Porcentagem({ valor }: { valor: string | null | undefined }) {
  if (valor === null || valor === undefined) return <SemCotacao />
  return <span className={classes('numero', classeDaTendencia(valor))}>{formatarPorcentagem(valor, { sinal: true })}</span>
}

function Alocacao({ ativo, valorTotal }: { ativo: PosicaoDaCarteira; valorTotal: string | undefined }) {
  const alocacao = alocacaoPercentual(ativo, valorTotal)
  if (alocacao === null) return <SemCotacao />
  // a largura da barra é visual: o número ao lado é o que se lê
  const largura = `${alocacao.toDecimalPlaces(2).toFixed(2)}%`
  return (
    <div className={estilos.alocacao}>
      <span className="numero">{formatarPorcentagem(alocacao)}</span>
      <span className={estilos.trilhoDaAlocacao} aria-hidden="true">
        <span className={estilos.barraDaAlocacao} style={{ width: largura }} />
      </span>
    </div>
  )
}

function PrecoAtual({ ativo }: { ativo: PosicaoDaCarteira }) {
  if (!ativo.precoAtual) return <span className={estilos.semCotacao}>sem cotação</span>
  return (
    <>
      <ValorEmMoeda valorEmDolar={ativo.precoAtual} tipo="preco" />
      {ativo.cotacaoDesatualizada === true ? (
        <span className={estilos.cotacaoAnterior} title="A cotação de agora falhou; vale a última guardada.">
          cotação anterior
        </span>
      ) : null}
    </>
  )
}

function Pnl({ ativo }: { ativo: PosicaoDaCarteira }) {
  if (ativo.pnlNaoRealizado === null || ativo.pnlNaoRealizado === undefined) return <SemCotacao />
  return (
    <span className={classeDaTendencia(ativo.pnlNaoRealizado)}>
      <ValorEmMoeda valorEmDolar={ativo.pnlNaoRealizado} sinal />
      {ativo.pnlPercentual === null || ativo.pnlPercentual === undefined ? null : (
        <span className={classes('numero', estilos.pnlPercentual)}>
          {formatarPorcentagem(ativo.pnlPercentual, { sinal: true })}
        </span>
      )}
    </span>
  )
}

// o ticker abre a tela do ativo
function LinkDoAtivo({ ticker }: { ticker: string | undefined }) {
  if (!ticker) return null
  return (
    <Link to={`/ativos/${encodeURIComponent(ticker)}`} className={estilos.linkDoAtivo}>
      {ticker}
    </Link>
  )
}

interface Propriedades {
  readonly ativos: readonly PosicaoDaCarteira[]
  readonly valorTotal: string | undefined
}

// As posições abertas, da maior para a menor. No desktop e no tablet, uma
// tabela (larga, rola dentro do card); no celular, uma lista em linhas.
export function TabelaDeAtivos({ ativos, valorTotal }: Propriedades) {
  const idDoTitulo = useId()
  const ordenados = ordenarPorValor(ativos)

  return (
    <section className={estilos.ativos} aria-labelledby={idDoTitulo}>
      <div className={estilos.cabecalhoDoCard}>
        <h2 id={idDoTitulo} className={estilos.tituloDoCard}>
          Seus ativos
        </h2>
        <Link to="/ativos" className={estilos.linkDoCard}>
          Ver detalhes <span aria-hidden="true">→</span>
        </Link>
      </div>
      {ordenados.length === 0 ? (
        <p className={estilos.semPosicoes}>Nenhuma posição aberta: todos os ativos já foram vendidos.</p>
      ) : (
        <>
          <div className={estilos.rolagemDaTabela}>
            <table className={estilos.tabela}>
              <thead>
                <tr>
                  <th scope="col">Ativo</th>
                  <th scope="col">Quantidade</th>
                  <th scope="col">Preço médio</th>
                  <th scope="col">Preço atual</th>
                  <th scope="col">24h</th>
                  <th scope="col">Valor</th>
                  <th scope="col">PNL</th>
                  <th scope="col">Alocação</th>
                </tr>
              </thead>
              <tbody>
                {ordenados.map((ativo) => (
                  <tr key={ativo.ticker}>
                    <th scope="row">
                      <LinkDoAtivo ticker={ativo.ticker} />
                    </th>
                    <td className="numero">{formatarQuantidade(ativo.saldo ?? '0')}</td>
                    <td>
                      <ValorEmMoeda valorEmDolar={ativo.precoMedio ?? '0'} tipo="preco" />
                    </td>
                    <td>
                      <PrecoAtual ativo={ativo} />
                    </td>
                    <td>
                      <Porcentagem valor={ativo.variacao24hPercentual} />
                    </td>
                    <td>{ativo.valorAtual ? <ValorEmMoeda valorEmDolar={ativo.valorAtual} /> : <SemCotacao />}</td>
                    <td>
                      <Pnl ativo={ativo} />
                    </td>
                    <td>
                      <Alocacao ativo={ativo} valorTotal={valorTotal} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className={estilos.lista} aria-label="Seus ativos">
            {ordenados.map((ativo) => (
              <li key={ativo.ticker} className={estilos.itemDaLista}>
                <div className={estilos.ladoEsquerdo}>
                  <span className={estilos.tickerDaLista}>
                    <LinkDoAtivo ticker={ativo.ticker} /> <Porcentagem valor={ativo.variacao24hPercentual} />
                  </span>
                  <span className={estilos.apoio}>
                    médio <ValorEmMoeda valorEmDolar={ativo.precoMedio ?? '0'} tipo="preco" />
                  </span>
                </div>
                <div className={estilos.ladoDireito}>
                  {ativo.valorAtual ? (
                    <>
                      <ValorEmMoeda valorEmDolar={ativo.valorAtual} />
                      <Pnl ativo={ativo} />
                    </>
                  ) : (
                    <span className={estilos.semCotacao}>sem cotação</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
