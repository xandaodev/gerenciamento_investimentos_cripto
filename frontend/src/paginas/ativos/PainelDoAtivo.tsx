import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

import { ErroDaApi } from '../../api/cliente-http'
import { mensagemDoErro } from '../../api/erros'
import { getObterAtivoQueryKey } from '../../api/gerado/criptovision'
import type { DetalheDoAtivo } from '../../api/gerado/modelos'
import { useDetalheDoAtivo } from '../../carteira/atualizacao'
import { MOEDA_SEM_VELAS } from '../../carteira/carteira'
import botoes from '../../componentes/botoes.module.css'
import { CaixaDeAviso } from '../../componentes/CaixaDeAviso'
import { classes } from '../../componentes/classes'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { EstadoVazio } from '../../componentes/EstadoVazio'
import { SemCotacao } from '../../componentes/SemCotacao'
import { classeDaTendencia } from '../../componentes/tendencia'
import { Decimal } from '../../formatacao/decimal'
import { formatarPorcentagem, formatarQuantidade } from '../../formatacao/formatacao'
import { formatarDiaDoInstante, formatarHorario } from '../../formatacao/tempo'
import { ValorEmMoeda } from '../../moeda/ValorEmMoeda'
import estilos from './Ativos.module.css'
import { caminhoDoAtivo, comAtivo, type IntervaloDasVelas } from './ativos'
import { GraficoDoAtivo } from './GraficoDoAtivo'
import { TransacoesDoAtivo } from './TransacoesDoAtivo'

function temPosicao(ativo: DetalheDoAtivo): boolean {
  return new Decimal(ativo.saldo ?? '0').greaterThan(0)
}

function Metrica({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className={estilos.metrica}>
      <dt className={estilos.rotuloDaMetrica}>{rotulo}</dt>
      <dd className="numero">{children}</dd>
    </div>
  )
}

function Traco({ motivo }: { motivo: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="somente-leitor">{motivo}</span>
    </>
  )
}

// Grade de métricas (DESIGN.md, Ativos): 4 × 2 no desktop, 2 × 4 no celular
function Metricas({ ativo }: { ativo: DetalheDoAtivo }) {
  const posicao = temPosicao(ativo)
  const realizado = ativo.pnlRealizado ?? '0'
  const pnl = ativo.pnlNaoRealizado ?? null
  return (
    <dl className={estilos.metricas}>
      <Metrica rotulo="Quantidade">
        {formatarQuantidade(ativo.saldo ?? '0')} {ativo.ticker}
      </Metrica>
      <Metrica rotulo="Preço médio">
        {posicao ? (
          <ValorEmMoeda valorEmDolar={ativo.precoMedio ?? '0'} tipo="preco" />
        ) : (
          <Traco motivo="sem posição aberta" />
        )}
      </Metrica>
      <Metrica rotulo="Total investido">
        <ValorEmMoeda valorEmDolar={ativo.custoTotal ?? '0'} />
      </Metrica>
      <Metrica rotulo="Valor atual">
        {ativo.valorAtual ? <ValorEmMoeda valorEmDolar={ativo.valorAtual} /> : <SemCotacao />}
      </Metrica>
      <Metrica rotulo="PNL não realizado">
        {pnl === null ? (
          <SemCotacao />
        ) : (
          <span className={classeDaTendencia(pnl)}>
            <ValorEmMoeda valorEmDolar={pnl} sinal />
            {posicao && ativo.pnlPercentual ? ` (${formatarPorcentagem(ativo.pnlPercentual, { sinal: true })})` : null}
          </span>
        )}
      </Metrica>
      <Metrica rotulo="PNL realizado">
        <span className={classeDaTendencia(realizado)}>
          <ValorEmMoeda valorEmDolar={realizado} sinal />
        </span>
      </Metrica>
      <Metrica rotulo="Transações">{ativo.quantidadeDeTransacoes ?? 0}</Metrica>
      <Metrica rotulo="Primeira compra">
        {ativo.primeiraCompraEm ? formatarDiaDoInstante(ativo.primeiraCompraEm) : <Traco motivo="nenhuma compra" />}
      </Metrica>
    </dl>
  )
}

function Cotacao({ ativo }: { ativo: DetalheDoAtivo }) {
  if (!ativo.precoAtual) {
    return <p className={estilos.semCotacao}>Sem cotação agora. A Binance não respondeu e não há cotação guardada.</p>
  }
  const variacao = ativo.variacao24hPercentual ?? null
  return (
    <>
      <p className={estilos.preco}>
        <span className="somente-leitor">Preço atual: </span>
        <ValorEmMoeda valorEmDolar={ativo.precoAtual} tipo="preco" />
      </p>
      {variacao === null ? null : (
        <p className={estilos.variacao}>
          <span className={classes('numero', classeDaTendencia(variacao))}>
            {formatarPorcentagem(variacao, { sinal: true })}
          </span>{' '}
          <span className={estilos.apoio}>em 24h</span>
        </p>
      )}
      {ativo.cotacaoDesatualizada === true && ativo.cotacaoAtualizadaEm ? (
        <p className={estilos.cotacaoAnterior}>
          A cotação de agora falhou: vale a última guardada, das {formatarHorario(ativo.cotacaoAtualizadaEm)}.
        </p>
      ) : null}
    </>
  )
}

interface PropriedadesDoConteudo {
  readonly ativo: DetalheDoAtivo
  readonly intervalo: IntervaloDasVelas
  readonly aoMudarIntervalo: (intervalo: IntervaloDasVelas) => void
}

function Conteudo({ ativo, intervalo, aoMudarIntervalo }: PropriedadesDoConteudo) {
  const idDoTitulo = useId()
  const ticker = ativo.ticker ?? ''
  const posicao = temPosicao(ativo)
  // simular precisa de uma posição; o USDT vale sempre 1
  const podeSimular = posicao && ticker !== MOEDA_SEM_VELAS

  return (
    <>
      <section className={classes(estilos.card, estilos.cabecalhoDoAtivo)} aria-labelledby={idDoTitulo}>
        <div className={estilos.topoDoAtivo}>
          <div className={estilos.identificacao}>
            <h2 id={idDoTitulo} className={estilos.ticker}>
              {ticker}
              {posicao ? null : <span className={estilos.etiqueta}>vendido por inteiro</span>}
            </h2>
            <Cotacao ativo={ativo} />
          </div>
          <div className={estilos.acoes}>
            {podeSimular ? (
              <Link to={comAtivo('/simulacoes', ticker)} className={botoes.destaque}>
                Simular
              </Link>
            ) : null}
            <Link to={comAtivo('/transacoes/nova', ticker)} className={botoes.secundario}>
              Comprar / vender
            </Link>
          </div>
        </div>
        <GraficoDoAtivo
          ticker={ticker}
          intervalo={intervalo}
          aoMudarIntervalo={aoMudarIntervalo}
          precoMedio={posicao ? (ativo.precoMedio ?? null) : null}
        />
      </section>
      <section aria-label={`Métricas de ${ticker}`}>
        <Metricas ativo={ativo} />
      </section>
      <TransacoesDoAtivo ticker={ticker} transacoes={ativo.transacoes ?? []} />
    </>
  )
}

function Carregando() {
  return (
    <div className={estilos.carregando} aria-busy="true">
      <span className="somente-leitor">Carregando o ativo</span>
      <Esqueleto altura="380px" />
      <Esqueleto altura="140px" />
    </div>
  )
}

function naoEncontrado(erro: unknown): boolean {
  return erro instanceof ErroDaApi && erro.status === 404
}

interface Propriedades {
  // o ticker pedido (da URL, ou o padrão de /ativos), em maiúsculas
  readonly ticker: string
  // se veio da URL: só então a tela troca um nome (bitcoin) pelo ticker (BTC)
  readonly naRota: boolean
  readonly intervalo: IntervaloDasVelas
  readonly aoMudarIntervalo: (intervalo: IntervaloDasVelas) => void
}

// Detalhe de um ativo da carteira (GET /api/v1/ativos/{ticker}), refeito a cada
// minuto com a aba visível, como o resumo
export function PainelDoAtivo({ ticker, naRota, intervalo, aoMudarIntervalo }: Propriedades) {
  const consulta = useDetalheDoAtivo(ticker)
  const navegar = useNavigate()
  const clienteDeConsultas = useQueryClient()
  const ativo = consulta.data

  // o backend normaliza nomes (bitcoin → BTC): a URL passa a ser a do ticker,
  // com o detalhe já recebido no cache dele, para o painel novo não piscar o
  // carregamento
  useEffect(() => {
    const doBackend = ativo?.ticker
    if (!naRota || ativo === undefined || !doBackend || doBackend === ticker) return
    clienteDeConsultas.setQueryData(getObterAtivoQueryKey(doBackend), ativo)
    void navegar(caminhoDoAtivo(doBackend, intervalo), { replace: true })
  }, [naRota, ativo, ticker, intervalo, navegar, clienteDeConsultas])

  if (ativo === undefined) {
    if (!consulta.isError) return <Carregando />
    if (naoEncontrado(consulta.error)) {
      return (
        <EstadoVazio
          titulo={`${ticker} não está na sua carteira`}
          acao={
            <Link to={comAtivo('/transacoes/nova', ticker)} className={botoes.secundario}>
              Registrar uma compra de {ticker}
            </Link>
          }
        >
          Nenhuma transação deste ativo foi registrada.
        </EstadoVazio>
      )
    }
    return (
      <EstadoDeErro
        erro={consulta.error}
        titulo={`Não foi possível carregar ${ticker}`}
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    )
  }

  return (
    <>
      {/* uma atualização falhou: os valores anteriores ficam, com o aviso */}
      {consulta.isRefetchError ? (
        <CaixaDeAviso titulo="Não foi possível atualizar">
          <p>
            Mostrando os valores das {formatarHorario(consulta.dataUpdatedAt)}. {mensagemDoErro(consulta.error)}
          </p>
        </CaixaDeAviso>
      ) : null}
      <Conteudo ativo={ativo} intervalo={intervalo} aoMudarIntervalo={aoMudarIntervalo} />
    </>
  )
}
