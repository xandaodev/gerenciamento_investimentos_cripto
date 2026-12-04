import { classeDaTendencia } from '../../componentes/tendencia'
import { formatarMoeda, formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { formatarDataEHora } from '../../formatacao/tempo'
import { CASAS_MAXIMAS, type Previa, type TipoDaTransacao } from './nova-transacao'
import estilos from './NovaTransacao.module.css'

interface Propriedades {
  readonly previa: Previa | null
  readonly tipo: TipoDaTransacao
  readonly ticker: string
  // a posição de hoje não pôde ser carregada
  readonly semPosicao: 'carregando' | 'falhou'
}

function Linha({ rotulo, children, destaque }: { rotulo: string; children: string; destaque?: string | undefined }) {
  return (
    <div className={estilos.linhaDaPrevia}>
      <dt>{rotulo}</dt>
      <dd className={destaque === undefined ? 'numero' : `numero ${destaque}`}>{children}</dd>
    </div>
  )
}

// A prévia antes de registrar (DESIGN.md, Nova transação): o total, a
// quantidade que será gravada e o efeito na posição. Sempre em dólar (USDT),
// a moeda em que a transação é registrada (decisão AS)
export function PreviaDaTransacao({ previa, tipo, ticker, semPosicao }: Propriedades) {
  if (previa === null) {
    return (
      <section className={estilos.previa} aria-label="Prévia">
        <p className={estilos.textoDaPrevia}>Preencha a quantidade e o preço para ver a prévia.</p>
      </section>
    )
  }
  const { efeito } = previa
  const venda = tipo === 'VENDA'
  const temTaxa = previa.taxa.greaterThan(0)
  return (
    <section className={estilos.previa} aria-label="Prévia">
      <dl className={estilos.linhasDaPrevia}>
        <Linha rotulo="Total">{formatarMoeda(previa.total, 'USD')}</Linha>
        <Linha rotulo="Quantidade">{`${formatarQuantidade(previa.quantidade, CASAS_MAXIMAS)} ${ticker}`}</Linha>
        {temTaxa ? (
          venda ? (
            <Linha rotulo="Você recebe, sem a taxa">{formatarMoeda(previa.total.minus(previa.taxa), 'USD')}</Linha>
          ) : (
            <Linha rotulo="Custo, com a taxa">{formatarMoeda(previa.total.plus(previa.taxa), 'USD')}</Linha>
          )
        ) : null}
        {efeito.tipo === 'compra' ? (
          <Linha rotulo="Seu preço médio vai para" destaque={estilos.efeito}>
            {efeito.precoMedioAnterior === null
              ? formatarPreco(efeito.precoMedioNovo, 'USD')
              : `${formatarPreco(efeito.precoMedioNovo, 'USD')} (era ${formatarPreco(efeito.precoMedioAnterior, 'USD')})`}
          </Linha>
        ) : null}
        {efeito.tipo === 'venda' ? (
          <>
            <Linha rotulo="Lucro realizado nesta venda" destaque={classeDaTendencia(efeito.lucroRealizado)}>
              {formatarMoeda(efeito.lucroRealizado, 'USD', { sinal: true })}
            </Linha>
            <Linha rotulo="Fica na carteira">{`${formatarQuantidade(efeito.saldoQueFica, CASAS_MAXIMAS)} ${ticker}`}</Linha>
          </>
        ) : null}
      </dl>
      {efeito.tipo === 'data-anterior' ? (
        <p className={estilos.textoDaPrevia}>
          A data é anterior à última transação de {ticker} ({formatarDataEHora(efeito.ultimaTransacaoEm)}). O{' '}
          {venda ? 'lucro realizado' : 'novo preço médio'} depende das operações seguintes e aparece na tela do ativo
          depois de registrar.
        </p>
      ) : null}
      {efeito.tipo === 'edicao' ? (
        <p className={estilos.textoDaPrevia}>
          Salvar refaz o histórico de {ticker}: o preço médio e o lucro realizado com a mudança aparecem na tela do
          ativo.
        </p>
      ) : null}
      {efeito.tipo === 'sem-posicao' ? (
        <p className={estilos.textoDaPrevia}>
          {semPosicao === 'carregando'
            ? `Carregando a sua posição em ${ticker}…`
            : `Não foi possível carregar a sua posição em ${ticker}. O ${venda ? 'lucro realizado' : 'novo preço médio'} aparece na tela do ativo depois de registrar.`}
        </p>
      ) : null}
    </section>
  )
}
