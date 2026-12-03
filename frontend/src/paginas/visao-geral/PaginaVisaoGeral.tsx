import { Link } from 'react-router'

import { mensagemDoErro } from '../../api/erros'
import { useObterResumo } from '../../api/gerado/criptovision'
import type { ResumoDaCarteira } from '../../api/gerado/modelos'
import botoes from '../../componentes/botoes.module.css'
import { CaixaDeAviso } from '../../componentes/CaixaDeAviso'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { EstadoVazio } from '../../componentes/EstadoVazio'
import { formatarHorario } from '../../formatacao/tempo'
import paginas from '../Pagina.module.css'
import { carteiraVazia, maioresPosicoes } from './carteira'
import { GraficoDeEvolucao } from './GraficoDeEvolucao'
import { MetricasDoPatrimonio } from './MetricasDoPatrimonio'
import { MiniVelas } from './MiniVelas'
import { TabelaDeAtivos } from './TabelaDeAtivos'
import estilos from './VisaoGeral.module.css'

// O resumo é refeito a cada minuto com a aba visível: é o TTL do cache de
// cotações do backend (cotacoes.cache.ttl). Com a aba escondida, o TanStack
// Query para de buscar (refetchIntervalInBackground é falso por padrão)
export const INTERVALO_DO_RESUMO_MS = 60_000

function juntar(tickers: readonly string[]): string {
  return tickers.join(', ')
}

// cotacoesParciais: algum ativo ficou sem cotação ou com a última guardada
function AvisoDeCotacoes({ resumo }: { resumo: ResumoDaCarteira }) {
  if (resumo.cotacoesParciais !== true) return null
  const semCotacao = resumo.ativosSemCotacao ?? []
  const anteriores = (resumo.ativos ?? [])
    .filter((ativo) => ativo.cotacaoDesatualizada === true)
    .flatMap((ativo) => (ativo.ticker ? [ativo.ticker] : []))
  return (
    <CaixaDeAviso titulo="Cotações parciais">
      {semCotacao.length > 0 ? (
        <p>
          Sem cotação agora: {juntar(semCotacao)}. {semCotacao.length === 1 ? 'Esse ativo fica' : 'Esses ativos ficam'}{' '}
          fora do patrimônio e do PNL não realizado até a cotação voltar.
        </p>
      ) : null}
      {anteriores.length > 0 ? (
        <p>
          Com a última cotação guardada: {juntar(anteriores)}.
          {resumo.cotacoesAtualizadasEm
            ? ` Os valores usam cotações de até as ${formatarHorario(resumo.cotacoesAtualizadasEm)}.`
            : null}
        </p>
      ) : null}
    </CaixaDeAviso>
  )
}

function AtalhoDeSimulacoes({ ticker }: { ticker: string | undefined }) {
  return (
    <Link to="/simulacoes" className={estilos.atalho}>
      <span className={estilos.rotuloDoAtalho}>Simular</span>
      <span className={estilos.tituloDoAtalho}>E se o {ticker ?? 'BTC'} chegar a quanto?</span>
      <span className={estilos.apoio}>
        Lucro num preço-alvo, perda numa queda, ou como uma nova compra muda o seu preço médio.
      </span>
    </Link>
  )
}

function Carregando() {
  return (
    <div className={estilos.carregando} aria-busy="true">
      <span className="somente-leitor">Carregando a visão geral</span>
      <Esqueleto altura="300px" />
      <Esqueleto altura="220px" />
    </div>
  )
}

function Conteudo({ resumo }: { resumo: ResumoDaCarteira }) {
  const ativos = resumo.ativos ?? []
  const maiores = maioresPosicoes(ativos)

  return (
    <>
      <AvisoDeCotacoes resumo={resumo} />
      <div className={estilos.linha}>
        <div className={`${estilos.card} ${estilos.principal}`}>
          <MetricasDoPatrimonio resumo={resumo} />
          <GraficoDeEvolucao />
        </div>
        {maiores.length > 0 ? (
          <div className={`${estilos.lateral} ${estilos.velas}`}>
            {maiores.map((posicao) => (
              <MiniVelas key={posicao.ticker} posicao={posicao} />
            ))}
          </div>
        ) : null}
      </div>
      <div className={estilos.linha}>
        <TabelaDeAtivos ativos={ativos} valorTotal={resumo.valorTotal} />
        <div className={estilos.lateral}>
          <AtalhoDeSimulacoes ticker={maiores[0]?.ticker} />
        </div>
      </div>
      {resumo.cotacoesAtualizadasEm ? (
        <p className={estilos.rodapeDasCotacoes}>
          Cotações de {formatarHorario(resumo.cotacoesAtualizadasEm)}. Com a página aberta, os valores se atualizam a
          cada minuto.
        </p>
      ) : null}
    </>
  )
}

// Visão geral (etapa 2.7): o patrimônio de agora, a evolução, as duas maiores
// posições em velas e a tabela de ativos. Valores da API em USDT, mostrados na
// moeda escolhida no cabeçalho.
export function PaginaVisaoGeral() {
  const consulta = useObterResumo({ query: { refetchInterval: INTERVALO_DO_RESUMO_MS } })

  const resumo = consulta.data

  let corpo
  if (resumo === undefined) {
    // ainda sem nenhum resumo: carregando, ou a primeira busca falhou
    corpo = consulta.isError ? (
      <EstadoDeErro
        erro={consulta.error}
        titulo="Não foi possível carregar a carteira"
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    ) : (
      <Carregando />
    )
  } else if (carteiraVazia(resumo)) {
    corpo = (
      <EstadoVazio
        titulo="A sua carteira está vazia"
        acao={
          <Link to="/transacoes/nova" className={botoes.secundario}>
            Registrar a primeira transação
          </Link>
        }
      >
        Registre uma compra para ver aqui o patrimônio, a evolução e o resultado de cada ativo.
      </EstadoVazio>
    )
  } else {
    corpo = (
      <>
        {/* uma atualização falhou: os valores anteriores ficam, com o aviso */}
        {consulta.isRefetchError ? (
          <CaixaDeAviso titulo="Não foi possível atualizar">
            <p>
              Mostrando os valores das {formatarHorario(consulta.dataUpdatedAt)}. {mensagemDoErro(consulta.error)}
            </p>
          </CaixaDeAviso>
        ) : null}
        <Conteudo resumo={resumo} />
      </>
    )
  }

  return (
    <>
      <title>Visão geral · CriptoVision</title>
      <h1 className={paginas.titulo}>Visão geral</h1>
      {corpo}
    </>
  )
}
