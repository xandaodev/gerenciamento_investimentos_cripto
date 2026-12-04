import type { ResumoDaCarteira } from '../../api/gerado/modelos'
import { classeDaTendencia } from '../../componentes/tendencia'
import { formatarPorcentagem } from '../../formatacao/formatacao'
import { ValorEmMoeda } from '../../moeda/ValorEmMoeda'
import { custoDasPosicoes } from '../../carteira/carteira'
import estilos from './VisaoGeral.module.css'

const ZERO = '0'

interface Metrica {
  readonly rotulo: string
  readonly valor: string
  readonly explicacao: string
  readonly comSinal: boolean
}

// Patrimônio, variação de 24 horas e as quatro métricas (no celular, em 2×2).
// Valores em USDT da API, convertidos para a moeda exibida pela PTAX de venda.
export function MetricasDoPatrimonio({ resumo }: { resumo: ResumoDaCarteira }) {
  const variacaoValor = resumo.variacao24hValor ?? ZERO
  const variacaoPercentual = resumo.variacao24hPercentual ?? ZERO

  const metricas: readonly Metrica[] = [
    {
      rotulo: 'Total investido',
      valor: custoDasPosicoes(resumo.ativos ?? []).toFixed(),
      explicacao: 'Custo das posições abertas, pelo preço pago, com as taxas.',
      comSinal: false,
    },
    {
      rotulo: 'PNL não realizado',
      valor: resumo.pnlNaoRealizado ?? ZERO,
      explicacao: 'Lucro ou prejuízo das posições abertas, se fossem vendidas pela cotação atual.',
      comSinal: true,
    },
    {
      rotulo: 'PNL realizado',
      valor: resumo.pnlRealizado ?? ZERO,
      explicacao: 'Lucro ou prejuízo já realizado nas vendas, descontadas as taxas.',
      comSinal: true,
    },
    {
      rotulo: 'PNL total (histórico)',
      valor: resumo.pnlTotal ?? ZERO,
      explicacao: 'Realizado mais não realizado, desde a primeira transação.',
      comSinal: true,
    },
  ]

  return (
    <div className={estilos.patrimonio}>
      <div className={estilos.total}>
        <h2 className={estilos.rotuloDeSecao}>Patrimônio em cripto</h2>
        <p className={estilos.valorPrincipal}>
          <ValorEmMoeda valorEmDolar={resumo.valorTotal ?? ZERO} />
        </p>
        <p className={estilos.variacao}>
          <span className={classeDaTendencia(variacaoValor)}>
            <ValorEmMoeda valorEmDolar={variacaoValor} sinal />{' '}
            <span className="numero">({formatarPorcentagem(variacaoPercentual, { sinal: true })})</span>
          </span>{' '}
          <span className={estilos.apoio}>nas últimas 24h</span>
        </p>
      </div>
      <dl className={estilos.metricas}>
        {metricas.map((metrica) => (
          <div key={metrica.rotulo} className={estilos.metrica}>
            <dt className={estilos.rotuloDaMetrica} title={metrica.explicacao}>
              {metrica.rotulo}
            </dt>
            <dd className={classeDaTendencia(metrica.comSinal ? metrica.valor : null)}>
              <ValorEmMoeda valorEmDolar={metrica.valor} sinal={metrica.comSinal} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
