import { useCallback } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'

import { useResumo } from '../../carteira/atualizacao'
import { carteiraVazia } from '../../carteira/carteira'
import botoes from '../../componentes/botoes.module.css'
import { classes } from '../../componentes/classes'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { EstadoVazio } from '../../componentes/EstadoVazio'
import { mensagemDaTransacaoRegistrada, transacaoRegistradaDe } from '../nova-transacao/nova-transacao'
import paginas from '../Pagina.module.css'
import estilos from './Ativos.module.css'
import {
  caminhoDaLista,
  INTERVALO_PADRAO,
  PARAMETRO_DO_INTERVALO,
  intervaloDaBusca,
  itensDaLista,
  tickerDaRota,
  tickerPadrao,
  type IntervaloDasVelas,
} from './ativos'
import { ListaDeAtivos } from './ListaDeAtivos'
import { PainelDoAtivo } from './PainelDoAtivo'

function CarregandoALista() {
  return (
    <div className={estilos.carregando} aria-busy="true">
      <span className="somente-leitor">Carregando os ativos</span>
      <Esqueleto altura="240px" />
    </div>
  )
}

// Ativos (etapa 2.8): a lista lateral das posições e, ao lado, o detalhe do
// ativo escolhido (preço, velas com o preço médio, métricas e transações).
// /ativos abre a maior posição; /ativos/BTC, a escolhida. No celular, /ativos
// mostra só a lista, e /ativos/BTC só o detalhe, com o caminho de volta.
export function PaginaAtivos() {
  const parametros = useParams()
  const [busca, setBusca] = useSearchParams()
  // a Nova transação acabou de registrar uma compra ou venda deste ativo
  const registrada = transacaoRegistradaDe(useLocation().state)
  const intervalo = intervaloDaBusca(busca.get(PARAMETRO_DO_INTERVALO))
  const consulta = useResumo()
  const resumo = consulta.data

  const daRota = tickerDaRota(parametros.ticker)
  const itens = resumo === undefined ? null : itensDaLista(resumo)
  const ticker = daRota ?? (itens === null ? null : tickerPadrao(itens))

  const mudarIntervalo = useCallback(
    (escolhido: IntervaloDasVelas) => {
      setBusca(
        (atual) => {
          const nova = new URLSearchParams(atual)
          if (escolhido.valor === INTERVALO_PADRAO.valor) nova.delete(PARAMETRO_DO_INTERVALO)
          else nova.set(PARAMETRO_DO_INTERVALO, escolhido.valor)
          return nova
        },
        { replace: true },
      )
    },
    [setBusca],
  )

  let lista
  if (resumo === undefined || itens === null) {
    lista = consulta.isError ? (
      <EstadoDeErro
        erro={consulta.error}
        titulo="Não foi possível carregar os ativos"
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    ) : (
      <CarregandoALista />
    )
  } else {
    lista = (
      <ListaDeAtivos
        itens={itens}
        valorTotal={resumo.valorTotal}
        selecao={{ ticker, naRota: daRota !== null, intervalo }}
      />
    )
  }

  // com a carteira vazia e nenhum ativo na URL, não há o que detalhar
  const vazia = resumo !== undefined && carteiraVazia(resumo) && daRota === null

  return (
    <>
      <title>{ticker === null ? 'Ativos · CriptoVision' : `${ticker} · Ativos · CriptoVision`}</title>
      <h1 className={paginas.titulo}>Ativos</h1>
      {registrada === null ? null : (
        <p className={estilos.confirmacao} role="status">
          {mensagemDaTransacaoRegistrada(registrada)}
        </p>
      )}
      {vazia ? (
        <EstadoVazio
          titulo="Nenhum ativo ainda"
          acao={
            <Link to="/transacoes/nova" className={botoes.secundario}>
              Registrar a primeira transação
            </Link>
          }
        >
          Registre uma compra para acompanhar aqui o preço, as velas e o resultado de cada ativo.
        </EstadoVazio>
      ) : (
        <div className={classes(estilos.layout, daRota === null ? estilos.semAtivoNaRota : estilos.comAtivoNaRota)}>
          <div className={estilos.colunaDaLista}>{lista}</div>
          <div className={estilos.colunaDoDetalhe}>
            {daRota !== null ? (
              <Link to={caminhoDaLista(intervalo)} className={estilos.voltar}>
                <span aria-hidden="true">←</span> Todos os ativos
              </Link>
            ) : null}
            {ticker === null ? null : (
              <PainelDoAtivo
                key={ticker}
                ticker={ticker}
                naRota={daRota !== null}
                intervalo={intervalo}
                aoMudarIntervalo={mudarIntervalo}
              />
            )}
          </div>
        </div>
      )}
    </>
  )
}
