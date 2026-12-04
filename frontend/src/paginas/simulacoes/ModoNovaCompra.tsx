import { simularNovaCompra } from '../../calculos/simulacoes'
import { classeDaTendencia } from '../../componentes/tendencia'
import { Decimal } from '../../formatacao/decimal'
import { formatarMoeda, formatarPorcentagem, formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { CampoDeTexto } from '../../formularios/CampoDeTexto'
import { valorDoCampo } from '../../formularios/numero-digitado'
import { CardDasEntradas, type PropriedadesDoModo } from './CardDasEntradas'
import { Metrica, ResultadoDaSimulacao, SemResultado } from './ResultadoDaSimulacao'
import { cotacaoDoAtivo, erroDoCampo, juntar, marcasNaRegua, posicaoDoAtivo, type MarcaDaRegua } from './simulacoes'
import estilos from './Simulacoes.module.css'

// a régua da compra fica mais justa que a do alvo: os preços costumam estar perto
const FOLGA_DA_REGUA = { abaixo: 0.03, acima: 0.03 }

// "sobe 1,76% (era US$ 61.250,00)", "cai 2,10% (…)" ou "não muda (…)", com a
// variação arredondada nas 2 casas mostradas
function variacaoDoMedio(diferenca: Decimal | null, anterior: Decimal | null): string | undefined {
  if (diferenca === null || anterior === null) return undefined
  const era = `(era ${formatarPreco(anterior, 'USD')})`
  const arredondada = diferenca.toDecimalPlaces(2)
  if (arredondada.isZero()) return `não muda ${era}`
  return `${arredondada.isNegative() ? 'cai' : 'sobe'} ${formatarPorcentagem(arredondada.abs())} ${era}`
}

// Nova compra (o simulador de DCA, BUSINESS_RULES §22.8 e §23): como comprar um
// valor, a um preço, muda o preço médio
export function ModoNovaCompra({ ativo, campos, aoMudarCampos, seletor }: PropriedadesDoModo) {
  const ticker = ativo.ticker ?? ''
  const posicao = posicaoDoAtivo(ativo)
  const cotacao = cotacaoDoAtivo(ativo)
  const erroDoAporte = erroDoCampo(campos.aporte)
  const erroDoPreco = erroDoCampo(campos.precoDaCompra)
  const aporte = valorDoCampo(campos.aporte)
  const preco = valorDoCampo(campos.precoDaCompra)
  const simulacao = aporte === null || preco === null ? null : simularNovaCompra(posicao, aporte, preco)

  const entradas = (
    <CardDasEntradas seletor={seletor}>
      <div className={estilos.campoGrande}>
        <CampoDeTexto
          rotulo="Quanto você compraria (US$)"
          value={campos.aporte}
          onChange={(evento) => {
            aoMudarCampos({ aporte: evento.target.value })
          }}
          inputMode="decimal"
          autoComplete="off"
          numerico
          erro={erroDoAporte}
        />
      </div>
      <CampoDeTexto
        rotulo="A que preço (US$)"
        value={campos.precoDaCompra}
        onChange={(evento) => {
          aoMudarCampos({ precoDaCompra: evento.target.value })
        }}
        inputMode="decimal"
        autoComplete="off"
        numerico
        dica={
          cotacao === null
            ? 'Sem cotação agora: digite o preço.'
            : 'Abre com a cotação de hoje. Mude para simular uma compra num preço limite.'
        }
        erro={erroDoPreco}
      />
    </CardDasEntradas>
  )

  if (simulacao === null || aporte === null || preco === null) {
    return (
      <>
        {entradas}
        <SemResultado motivo="Digite o valor e o preço da compra, maiores que zero, para ver o resultado." />
      </>
    )
  }

  const marcas: MarcaDaRegua[] = []
  if (simulacao.pmAtual !== null) marcas.push({ rotulo: 'Médio atual', valor: simulacao.pmAtual, tom: 'apagado' })
  marcas.push({ rotulo: 'Novo médio', valor: simulacao.novoPM, tom: 'destaque' })
  marcas.push({ rotulo: 'Compra', valor: preco })
  const descricaoDaRegua = juntar(
    [
      simulacao.pmAtual === null ? null : `médio atual ${formatarPreco(simulacao.pmAtual, 'USD')}`,
      `novo médio ${formatarPreco(simulacao.novoPM, 'USD')}`,
      `compra ${formatarPreco(preco, 'USD')}`,
    ],
    ', ',
  )

  return (
    <>
      {entradas}
      <ResultadoDaSimulacao
        frase={`Comprando ${formatarMoeda(aporte, 'USD')} de ${ticker} a ${formatarPreco(preco, 'USD')}, o seu preço médio vai para`}
        principal={{
          texto: formatarPreco(simulacao.novoPM, 'USD'),
          // um preço médio menor é bom (alta), um maior, ruim (baixa)
          classe: simulacao.diferencaPM === null ? undefined : classeDaTendencia(simulacao.diferencaPM.negated()),
        }}
        apoio={variacaoDoMedio(simulacao.diferencaPM, simulacao.pmAtual)}
        regua={{
          marcas: marcasNaRegua(marcas, FOLGA_DA_REGUA),
          descricao: `Régua de preços: ${descricaoDaRegua ?? ''}.`,
        }}
        metricas={
          <>
            <Metrica rotulo="Quantidade comprada">
              {formatarQuantidade(simulacao.qtdComprada)} {ticker}
            </Metrica>
            <Metrica rotulo="Nova quantidade total">
              {formatarQuantidade(simulacao.novoSaldoTotal)} {ticker}
            </Metrica>
            <Metrica rotulo="Total investido">{formatarMoeda(simulacao.novoCusto, 'USD')}</Metrica>
            <Metrica rotulo="Do preço da compra ao novo médio">
              {formatarPorcentagem(simulacao.valorizacaoNecessaria, { sinal: true })}
            </Metrica>
          </>
        }
      />
    </>
  )
}
