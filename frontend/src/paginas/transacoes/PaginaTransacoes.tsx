import { keepPreviousData } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useOutlet, useSearchParams, type NavigateOptions } from 'react-router'

import { useListarTransacoes } from '../../api/gerado/criptovision'
import type { TransacaoDoUsuario } from '../../api/gerado/modelos'
import { useResumo } from '../../carteira/atualizacao'
import botoes from '../../componentes/botoes.module.css'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { EstadoVazio } from '../../componentes/EstadoVazio'
import paginas from '../Pagina.module.css'
import { ExclusaoDaTransacao } from './ExclusaoDaTransacao'
import { FiltrosDasTransacoes } from './FiltrosDasTransacoes'
import type { ContextoDaLista } from './PaginaEditarTransacao'
import { TabelaDeTransacoes } from './TabelaDeTransacoes'
import {
  ativosDoFiltro,
  buscaComFiltros,
  buscaComPagina,
  buscaSemFiltros,
  filtrosDaBusca,
  mensagemDaMudanca,
  paginaDaBusca,
  parametrosDaConsulta,
  temFiltros,
  textoDoTotal,
  type FiltrosDasTransacoes as Filtros,
} from './transacoes'
import estilos from './Transacoes.module.css'

function Carregando() {
  return (
    <div className={estilos.carregando} aria-busy="true">
      <span className="somente-leitor">Carregando as transações</span>
      <Esqueleto altura="320px" />
    </div>
  )
}

interface PropriedadesDaPaginacao {
  readonly pagina: number
  readonly totalDePaginas: number
  readonly aoMudar: (pagina: number) => void
}

function Paginacao({ pagina, totalDePaginas, aoMudar }: PropriedadesDaPaginacao) {
  if (totalDePaginas <= 1) return null
  return (
    <nav className={estilos.paginacao} aria-label="Páginas">
      <button
        type="button"
        className={botoes.secundario}
        disabled={pagina <= 0}
        onClick={() => {
          aoMudar(pagina - 1)
        }}
      >
        <span aria-hidden="true">←</span> Anterior
      </button>
      <span className={estilos.apoio}>
        Página {pagina + 1} de {totalDePaginas}
      </span>
      <button
        type="button"
        className={botoes.secundario}
        disabled={pagina >= totalDePaginas - 1}
        onClick={() => {
          aoMudar(pagina + 1)
        }}
      >
        Próxima <span aria-hidden="true">→</span>
      </button>
    </nav>
  )
}

// Transações (etapa 2.9b, BUSINESS_RULES §22.7): o histórico inteiro, da mais
// nova para a mais antiga, 20 por página, com filtros por ativo, tipo e
// período na URL. Cada transação pode ser editada (o formulário da Nova
// transação, num diálogo em /transacoes/42/editar, com a lista atrás) ou
// excluída, com confirmação. Valores em dólar, como foram registrados
export function PaginaTransacoes() {
  const [busca, setBusca] = useSearchParams()
  const { search } = useLocation()

  // A busca pedida por último. O setSearchParams monta a URL nova a partir da
  // busca do último render, e a navegação no navegador não é imediata: dois
  // filtros mudados em seguida (o "De" e o "Até") perderiam o primeiro. Cada
  // mudança parte da última pedida; quando a URL muda, vale a dela
  const buscaPedida = useRef<URLSearchParams | null>(null)
  useEffect(() => {
    buscaPedida.current = null
  }, [busca])
  function mudarBusca(mudar: (atual: URLSearchParams) => URLSearchParams, opcoes?: NavigateOptions) {
    const nova = mudar(buscaPedida.current ?? busca)
    buscaPedida.current = nova
    setBusca(nova, opcoes)
  }

  const filtros = filtrosDaBusca(busca)
  const pagina = paginaDaBusca(busca)
  const parametros = parametrosDaConsulta(filtros, pagina)
  const consulta = useListarTransacoes(parametros ?? undefined, {
    // trocar de página ou de filtro mantém a página anterior na tela até a
    // nova chegar, em vez de piscar o esqueleto
    query: { enabled: parametros !== null, placeholderData: keepPreviousData },
  })
  const resumo = useResumo()

  // a confirmação da última alteração ou exclusão
  const [confirmacao, setConfirmacao] = useState<string | null>(null)
  const [excluindo, setExcluindo] = useState<TransacaoDoUsuario | null>(null)
  const contexto: ContextoDaLista = {
    aoAlterar: (alterada) => {
      setConfirmacao(mensagemDaMudanca(alterada, 'alterada'))
    },
  }
  // o diálogo de edição, quando aberto (rota filha)
  const edicao = useOutlet(contexto)

  // uma página além da última (a última transação dela foi excluída, ou o
  // endereço veio assim): vai para a última que existe
  const totalDePaginas = consulta.isPlaceholderData ? undefined : consulta.data?.totalPaginas
  useEffect(() => {
    if (totalDePaginas === undefined || pagina === 0 || pagina < totalDePaginas) return
    setBusca((atual) => buscaComPagina(atual, totalDePaginas - 1), { replace: true })
  }, [pagina, totalDePaginas, setBusca])

  function mudarFiltros(mudanca: Partial<Filtros>) {
    mudarBusca((atual) => buscaComFiltros(atual, mudanca), { replace: true })
  }

  function limparFiltros() {
    mudarBusca(buscaSemFiltros, { replace: true })
  }

  function mudarPagina(nova: number) {
    mudarBusca((atual) => buscaComPagina(atual, nova))
    window.scrollTo({ top: 0 })
  }

  const dados = consulta.data
  let conteudo
  if (parametros === null) {
    // período ao contrário: o erro está no filtro
    conteudo = null
  } else if (consulta.isError) {
    conteudo = (
      <EstadoDeErro
        erro={consulta.error}
        titulo="Não foi possível carregar as transações"
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    )
  } else if (dados === undefined) {
    conteudo = <Carregando />
  } else if ((dados.totalItens ?? 0) === 0) {
    conteudo = temFiltros(filtros) ? (
      <EstadoVazio
        titulo="Nenhuma transação com esses filtros"
        acao={
          <button
            type="button"
            className={botoes.secundario}
            onClick={limparFiltros}
          >
            Limpar filtros
          </button>
        }
      />
    ) : (
      <EstadoVazio
        titulo="Nenhuma transação ainda"
        acao={
          <Link to="/transacoes/nova" className={botoes.secundario}>
            Registrar a primeira transação
          </Link>
        }
      >
        Registre uma compra ou venda para ver aqui o seu histórico.
      </EstadoVazio>
    )
  } else {
    conteudo = (
      <section className={estilos.card} aria-label="Histórico" aria-busy={consulta.isFetching || undefined}>
        <div className={estilos.cabecalhoDoCard}>
          <p className={estilos.total}>{textoDoTotal(dados.totalItens ?? 0)}</p>
          <p className={estilos.apoio}>Valores em dólar (USDT), como foram registrados. O total não inclui a taxa.</p>
        </div>
        <TabelaDeTransacoes transacoes={dados.itens ?? []} busca={search} aoExcluir={setExcluindo} />
        <Paginacao pagina={pagina} totalDePaginas={dados.totalPaginas ?? 0} aoMudar={mudarPagina} />
      </section>
    )
  }

  return (
    <>
      {/* com a edição aberta, o título da aba é o do diálogo */}
      {edicao === null ? <title>Transações · CriptoVision</title> : null}
      <h1 className={paginas.titulo}>Transações</h1>
      {confirmacao === null ? null : (
        <p className={estilos.confirmacao} role="status">
          {confirmacao}
        </p>
      )}
      <FiltrosDasTransacoes
        filtros={filtros}
        ativos={ativosDoFiltro(resumo.data, filtros.ativo)}
        aoMudar={mudarFiltros}
        aoLimpar={limparFiltros}
      />
      {conteudo}
      {excluindo === null ? null : (
        <ExclusaoDaTransacao
          transacao={excluindo}
          aoFechar={() => {
            setExcluindo(null)
          }}
          aoExcluir={(excluida) => {
            setExcluindo(null)
            setConfirmacao(mensagemDaMudanca(excluida, 'excluida'))
          }}
        />
      )}
      {edicao}
    </>
  )
}
