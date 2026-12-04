import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import type { PosicaoDaCarteira } from '../../api/gerado/modelos'
import { useResumo } from '../../carteira/atualizacao'
import botoes from '../../componentes/botoes.module.css'
import { CaixaDeAviso } from '../../componentes/CaixaDeAviso'
import { ControleSegmentado } from '../../componentes/ControleSegmentado'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { EstadoVazio } from '../../componentes/EstadoVazio'
import { SemCotacao } from '../../componentes/SemCotacao'
import { formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { formatarHorario } from '../../formatacao/tempo'
import { PARAMETRO_DO_ATIVO } from '../ativos/ativos'
import paginas from '../Pagina.module.css'
import type { PropriedadesDoModo } from './CardDasEntradas'
import { ModoNovaCompra } from './ModoNovaCompra'
import { ModoPrecoAlvo } from './ModoPrecoAlvo'
import { ModoVendaParcial } from './ModoVendaParcial'
import {
  ativoEscolhido,
  ativosSimulaveis,
  buscaDaSimulacao,
  camposIniciais,
  cotacaoDoAtivo,
  MODOS,
  modoDaBusca,
  PARAMETRO_DO_MODO,
  type CamposDaSimulacao,
  type ModoDaSimulacao,
} from './simulacoes'
import estilos from './Simulacoes.module.css'

const COMPONENTES_DOS_MODOS: Record<ModoDaSimulacao, (propriedades: PropriedadesDoModo) => ReactNode> = {
  'preco-alvo': ModoPrecoAlvo,
  'nova-compra': ModoNovaCompra,
  'venda-parcial': ModoVendaParcial,
}

function Carregando() {
  return (
    <div className={estilos.carregando} aria-busy="true">
      <span className="somente-leitor">Carregando a carteira</span>
      <Esqueleto altura="56px" />
      <Esqueleto altura="360px" />
    </div>
  )
}

function SeletorDeModo({ modo, aoMudar }: { readonly modo: ModoDaSimulacao; readonly aoMudar: (modo: ModoDaSimulacao) => void }) {
  return (
    <div className={estilos.modos} role="group" aria-label="Tipo de simulação">
      {MODOS.map((opcao) => (
        <button
          key={opcao.valor}
          type="button"
          className={estilos.modo}
          aria-pressed={opcao.valor === modo}
          onClick={() => {
            aoMudar(opcao.valor)
          }}
        >
          <span className={estilos.tituloDoModo}>{opcao.titulo}</span>{' '}
          <span className={estilos.descricaoDoModo}>{opcao.descricao}</span>
        </button>
      ))}
    </div>
  )
}

interface PropriedadesDoSeletor {
  readonly ativos: readonly PosicaoDaCarteira[]
  readonly ativo: PosicaoDaCarteira
  readonly aoMudar: (ticker: string) => void
}

// O ativo (os chips das posições abertas) e a posição de hoje nele
function SeletorDoAtivo({ ativos, ativo, aoMudar }: PropriedadesDoSeletor) {
  const ticker = ativo.ticker ?? ''
  const cotacao = cotacaoDoAtivo(ativo)
  return (
    <div className={estilos.grupo}>
      <p className={estilos.etapa} aria-hidden="true">
        Ativo
      </p>
      <ControleSegmentado
        rotulo="Ativo"
        opcoes={ativos.map((opcao) => ({ valor: opcao.ticker ?? '', rotulo: opcao.ticker ?? '' }))}
        valor={ticker}
        aoMudar={aoMudar}
        variante="chips"
        classe={estilos.ativos}
      />
      <p className={estilos.posicao}>
        Você tem{' '}
        <span className="numero">
          {formatarQuantidade(ativo.saldo ?? '0')} {ticker}
        </span>{' '}
        · preço médio <span className="numero">{formatarPreco(ativo.precoMedio ?? '0', 'USD')}</span> · hoje{' '}
        <span className="numero">{cotacao === null ? <SemCotacao /> : formatarPreco(cotacao, 'USD')}</span>
      </p>
      {ativo.cotacaoDesatualizada === true && ativo.cotacaoAtualizadaEm ? (
        <p className={estilos.cotacaoAnterior}>
          A cotação de agora falhou: vale a última guardada, das {formatarHorario(ativo.cotacaoAtualizadaEm)}.
        </p>
      ) : null}
    </div>
  )
}

interface PropriedadesDoSimulador {
  readonly ativos: readonly PosicaoDaCarteira[]
}

function Simulador({ ativos }: PropriedadesDoSimulador) {
  const [busca, setBusca] = useSearchParams()
  const modo = modoDaBusca(busca.get(PARAMETRO_DO_MODO))
  const escolha = ativoEscolhido(ativos, busca.get(PARAMETRO_DO_ATIVO))

  // Os campos de cada ativo, guardados ao trocar de ativo ou de modo. Um ativo
  // abre com a cotação do momento em que aparece: a cotação refeita a cada
  // minuto não mexe no que está na tela
  const [camposPorAtivo, setCamposPorAtivo] = useState<Readonly<Record<string, CamposDaSimulacao>>>({})
  if (escolha === null) return null
  const { ativo, pedidoSemPosicao } = escolha
  const ticker = ativo.ticker ?? ''
  const guardados = camposPorAtivo[ticker]
  if (guardados === undefined) {
    // ajuste do estado durante o render, como a documentação do React indica
    // para um valor derivado de outro (sem efeito e sem render a mais na tela)
    setCamposPorAtivo((atuais) => ({ ...atuais, [ticker]: camposIniciais(cotacaoDoAtivo(ativo)) }))
  }
  const campos = guardados ?? camposIniciais(cotacaoDoAtivo(ativo))

  function mudarCampos(mudanca: Partial<CamposDaSimulacao>) {
    setCamposPorAtivo((atuais) => ({ ...atuais, [ticker]: { ...campos, ...atuais[ticker], ...mudanca } }))
  }

  function mudarBusca(mudanca: { ticker?: string; modo?: ModoDaSimulacao }) {
    setBusca((atual) => buscaDaSimulacao(atual, mudanca), { replace: true })
  }

  const Modo = COMPONENTES_DOS_MODOS[modo]
  return (
    <>
      {pedidoSemPosicao === null ? null : (
        <CaixaDeAviso titulo={`Sem posição aberta em ${pedidoSemPosicao}`}>
          As simulações partem das suas posições abertas. Escolha um dos seus ativos abaixo.
        </CaixaDeAviso>
      )}
      <SeletorDeModo
        modo={modo}
        aoMudar={(novo) => {
          mudarBusca({ modo: novo })
        }}
      />
      <div className={estilos.simulador}>
        <Modo
          ativo={ativo}
          campos={campos}
          aoMudarCampos={mudarCampos}
          seletor={
            <SeletorDoAtivo
              ativos={ativos}
              ativo={ativo}
              aoMudar={(novo) => {
                mudarBusca({ ticker: novo })
              }}
            />
          }
        />
      </div>
      <p className={estilos.nota}>
        Valores em dólar (US$), como as cotações; o resultado também aparece em reais, pela PTAX. A simulação não
        considera taxas da corretora nem impostos.
      </p>
    </>
  )
}

// Simulações (etapa 2.10, BUSINESS_RULES §22.8): preço-alvo, nova compra e
// venda parcial sobre as posições abertas, com o cálculo na hora, sem chamar a
// API (decisão AA): as contas são as do backend, conferidas pelos casos
// compartilhados. O ativo e o modo ficam na URL (?ativo=BTC&modo=nova-compra)
export function PaginaSimulacoes() {
  const consulta = useResumo()
  const resumo = consulta.data

  let conteudo
  if (resumo === undefined) {
    conteudo = consulta.isError ? (
      <EstadoDeErro
        erro={consulta.error}
        titulo="Não foi possível carregar a carteira"
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    ) : (
      <Carregando />
    )
  } else {
    const ativos = ativosSimulaveis(resumo)
    conteudo =
      ativos.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma posição para simular"
          acao={
            <Link to="/transacoes/nova" className={botoes.secundario}>
              Registrar uma compra
            </Link>
          }
        >
          As simulações partem das suas posições abertas. Registre uma compra para testar cenários com ela.
        </EstadoVazio>
      ) : (
        <Simulador ativos={ativos} />
      )
  }

  return (
    <div className={estilos.pagina}>
      <title>Simulações · CriptoVision</title>
      <div className={estilos.cabecalho}>
        <h1 className={paginas.titulo}>Simulações</h1>
        <p className={estilos.subtitulo}>Teste cenários com a sua carteira real. Nada aqui altera as suas transações.</p>
      </div>
      {conteudo}
    </div>
  )
}
