import { useId } from 'react'

import { aplicarVenda, precoMedio } from '../../calculos/posicao'
import { quantidadeDaFatia } from '../../calculos/simulacoes'
import { classeDaTendencia } from '../../componentes/tendencia'
import { Decimal } from '../../formatacao/decimal'
import { formatarMoeda, formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { CardDasEntradas, type PropriedadesDoModo } from './CardDasEntradas'
import { Metrica, ResultadoDaSimulacao, SemResultado, Traco, useEmReais } from './ResultadoDaSimulacao'
import { cotacaoDoAtivo, FATIA_MAXIMA, FATIA_MINIMA, marcasDaFatia, PASSO_DA_FATIA, posicaoDoAtivo } from './simulacoes'
import estilos from './Simulacoes.module.css'

// Venda parcial (BUSINESS_RULES §22.8): vender uma fatia da posição na cotação
// de hoje, sem taxa, com a conta da venda do replay (aplicarVenda, a mesma da
// prévia da Nova transação)
export function ModoVendaParcial({ ativo, campos, aoMudarCampos, seletor }: PropriedadesDoModo) {
  const idDaFatia = useId()
  const idDaDica = useId()
  const ticker = ativo.ticker ?? ''
  const posicao = posicaoDoAtivo(ativo)
  const cotacao = cotacaoDoAtivo(ativo)
  const { fatia } = campos
  const quantidade = quantidadeDaFatia(posicao.saldo, fatia)
  const emReais = useEmReais()

  const entradas = (
    <CardDasEntradas seletor={seletor}>
      <div className={estilos.grupo}>
        <label htmlFor={idDaFatia} className={estilos.etapa}>
          Quanto da posição vender: {fatia}%
        </label>
        <input
          id={idDaFatia}
          type="range"
          className={estilos.fatia}
          min={FATIA_MINIMA}
          max={FATIA_MAXIMA}
          step={PASSO_DA_FATIA}
          value={fatia}
          aria-valuetext={`${String(fatia)}%, ${formatarQuantidade(quantidade)} ${ticker}`}
          aria-describedby={idDaDica}
          onChange={(evento) => {
            aoMudarCampos({ fatia: Number(evento.target.value) })
          }}
        />
        <p id={idDaDica} className={estilos.dica}>
          Usa a cotação de hoje. Mostra o lucro que você realizaria e o que fica na posição.
        </p>
      </div>
    </CardDasEntradas>
  )

  if (cotacao === null) {
    return (
      <>
        {entradas}
        <SemResultado motivo={`Sem cotação do ${ticker} agora: a venda parcial usa a cotação de hoje.`} />
      </>
    )
  }

  const venda = quantidade.isZero()
    ? null
    : aplicarVenda(posicao, { quantidade, precoUnitario: cotacao, taxa: new Decimal(0) })
  if (venda === null) {
    // uma posição de poucas casas: a fatia, cortada nas 18 casas, dá zero
    return (
      <>
        {entradas}
        <SemResultado motivo={`A posição é pequena demais para vender ${String(fatia)}% dela.`} />
      </>
    )
  }

  const medioQueFica = precoMedio(venda.posicao)
  const custoDaParteVendida = posicao.custoTotal.minus(venda.posicao.custoTotal)

  return (
    <>
      {entradas}
      <ResultadoDaSimulacao
        frase={`Vendendo ${String(fatia)}% (${formatarQuantidade(quantidade)} ${ticker}) a ${formatarPreco(cotacao, 'USD')}, você realizaria`}
        principal={{
          texto: formatarMoeda(venda.lucroRealizado, 'USD', { sinal: true }),
          classe: classeDaTendencia(venda.lucroRealizado),
        }}
        apoio={emReais(venda.lucroRealizado, { sinal: true }) ?? undefined}
        regua={{ marcas: marcasDaFatia(fatia), descricao: `Venda de ${String(fatia)}% da posição.` }}
        metricas={
          <>
            <Metrica rotulo="Você recebe">{formatarMoeda(venda.valorRecebido, 'USD')}</Metrica>
            <Metrica rotulo="Custo da parte vendida">{formatarMoeda(custoDaParteVendida, 'USD')}</Metrica>
            <Metrica rotulo="Fica na posição">
              {formatarQuantidade(venda.posicao.saldo)} {ticker}
            </Metrica>
            <Metrica rotulo="Preço médio que fica">
              {medioQueFica === null ? (
                <Traco motivo="nada: a posição é vendida por inteiro" />
              ) : (
                formatarPreco(medioQueFica, 'USD')
              )}
            </Metrica>
          </>
        }
      />
    </>
  )
}
