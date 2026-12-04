import { precoMedio } from '../../calculos/posicao'
import { precoDoAtalho, simularPrecoAlvo } from '../../calculos/simulacoes'
import { classes } from '../../componentes/classes'
import { SemCotacao } from '../../componentes/SemCotacao'
import { classeDaTendencia } from '../../componentes/tendencia'
import { formatarMoeda, formatarPorcentagem, formatarPreco } from '../../formatacao/formatacao'
import { CampoDeTexto } from '../../formularios/CampoDeTexto'
import { paraOCampo, valorDoCampo } from '../../formularios/numero-digitado'
import { CardDasEntradas, type PropriedadesDoModo } from './CardDasEntradas'
import { Metrica, ResultadoDaSimulacao, SemResultado, useEmReais } from './ResultadoDaSimulacao'
import {
  ATALHOS,
  cotacaoDoAtivo,
  erroDoCampo,
  juntar,
  marcasNaRegua,
  posicaoDoAtivo,
  rotuloDoAtalho,
  type MarcaDaRegua,
} from './simulacoes'
import estilos from './Simulacoes.module.css'

// Preço-alvo (BUSINESS_RULES §22.8 e §24.1): o resultado de vender toda a
// posição num preço, sobre o custo exato, e a distância para o preço de hoje
export function ModoPrecoAlvo({ ativo, campos, aoMudarCampos, seletor }: PropriedadesDoModo) {
  const ticker = ativo.ticker ?? ''
  const posicao = posicaoDoAtivo(ativo)
  const cotacao = cotacaoDoAtivo(ativo)
  const erro = erroDoCampo(campos.alvo)
  const alvo = valorDoCampo(campos.alvo)
  const simulacao = alvo === null ? null : simularPrecoAlvo(posicao, alvo, cotacao)
  const emReais = useEmReais()

  const entradas = (
    <CardDasEntradas seletor={seletor}>
      <div className={estilos.grupo}>
        <div className={estilos.campoGrande}>
          <CampoDeTexto
            rotulo={`Preço-alvo do ${ticker} (US$)`}
            value={campos.alvo}
            onChange={(evento) => {
              aoMudarCampos({ alvo: evento.target.value })
            }}
            inputMode="decimal"
            autoComplete="off"
            numerico
            erro={erro}
          />
        </div>
        {cotacao === null ? (
          <p className={estilos.dica}>Sem cotação agora: digite o preço-alvo.</p>
        ) : (
          <div className={estilos.atalhos} role="group" aria-label="Atalhos sobre a cotação de hoje">
            {ATALHOS.map((percentual) => (
              <button
                key={percentual}
                type="button"
                className={classes(estilos.atalho, classeDaTendencia(String(percentual)))}
                onClick={() => {
                  aoMudarCampos({ alvo: paraOCampo(precoDoAtalho(cotacao, percentual)) })
                }}
              >
                {rotuloDoAtalho(percentual)}
              </button>
            ))}
          </div>
        )}
      </div>
    </CardDasEntradas>
  )

  if (simulacao === null || alvo === null) {
    return (
      <>
        {entradas}
        <SemResultado motivo="Digite um preço-alvo maior que zero para ver o resultado." />
      </>
    )
  }

  const medio = precoMedio(posicao)
  const marcas: MarcaDaRegua[] = []
  if (medio !== null) marcas.push({ rotulo: 'Preço médio', valor: medio, tom: 'apagado' })
  if (cotacao !== null) marcas.push({ rotulo: 'Hoje', valor: cotacao })
  marcas.push({ rotulo: 'Alvo', valor: alvo, tom: 'destaque' })
  const descricaoDaRegua = juntar(
    [
      medio === null ? null : `preço médio ${formatarPreco(medio, 'USD')}`,
      cotacao === null ? null : `hoje ${formatarPreco(cotacao, 'USD')}`,
      `alvo ${formatarPreco(alvo, 'USD')}`,
    ],
    ', ',
  )

  const emReal = emReais(simulacao.lucro, { sinal: true })
  const sobreOMedio =
    simulacao.percentual === null
      ? null
      : `${formatarPorcentagem(simulacao.percentual, { sinal: true })} sobre o preço médio`

  return (
    <>
      {entradas}
      <ResultadoDaSimulacao
        frase={`Se o ${ticker} chegar a ${formatarPreco(alvo, 'USD')}, o seu resultado sobre o preço médio será`}
        principal={{
          texto: formatarMoeda(simulacao.lucro, 'USD', { sinal: true }),
          classe: classeDaTendencia(simulacao.lucro),
        }}
        apoio={juntar([emReal, sobreOMedio])}
        regua={{ marcas: marcasNaRegua(marcas), descricao: `Régua de preços: ${descricaoDaRegua ?? ''}.` }}
        metricas={
          <>
            <Metrica rotulo="Posição hoje">
              {simulacao.valorAtual === null ? <SemCotacao /> : formatarMoeda(simulacao.valorAtual, 'USD')}
            </Metrica>
            <Metrica rotulo="Posição no alvo">{formatarMoeda(simulacao.valorNoAlvo, 'USD')}</Metrica>
            <Metrica rotulo="Distância do preço de hoje">
              {simulacao.distanciaPercentual === null ? (
                <SemCotacao />
              ) : (
                <span className={classeDaTendencia(simulacao.distanciaPercentual)}>
                  {formatarPorcentagem(simulacao.distanciaPercentual, { sinal: true })}
                </span>
              )}
            </Metrica>
            <Metrica rotulo="Ganho ou perda em relação a hoje">
              {simulacao.ganhoSobreHoje === null ? (
                <SemCotacao />
              ) : (
                <span className={classeDaTendencia(simulacao.ganhoSobreHoje)}>
                  {formatarMoeda(simulacao.ganhoSobreHoje, 'USD', { sinal: true })}
                </span>
              )}
            </Metrica>
          </>
        }
      />
    </>
  )
}
