import { Decimal } from '../formatacao/decimal'
import { formatarDataCurta, formatarMoeda, formatarPorcentagem } from '../formatacao/formatacao'
import { Esqueleto } from '../componentes/Esqueleto'
import { useCambio } from '../moeda/conversao'
import estilos from './CotacaoDoDolar.module.css'

const EXPLICACAO =
  'PTAX de fechamento do Banco Central (taxa de venda). É publicada uma vez por dia útil, ' +
  'por volta das 13h de Brasília: não é uma cotação em tempo real.'

// cor só reforça o sinal + ou −, que já está no texto
function classeDe(variacao: string | null): string | undefined {
  if (variacao === null) return undefined
  const valor = new Decimal(variacao).toDecimalPlaces(2)
  if (valor.isZero()) return undefined
  return valor.isNegative() ? estilos.baixa : estilos.alta
}

// Dólar sempre visível no cabeçalho, sempre com a data do boletim (DESIGN.md §3)
export function CotacaoDoDolar() {
  const { data: cambio, isPending, isError } = useCambio()

  if (isPending) {
    return (
      <span className={estilos.cotacao} aria-busy="true">
        <Esqueleto largura="9em" />
        <span className="somente-leitor">Carregando a cotação do dólar</span>
      </span>
    )
  }

  if (isError || cambio.venda === undefined || cambio.data === undefined) {
    return (
      <span className={estilos.cotacao} title={EXPLICACAO}>
        Dólar indisponível
      </span>
    )
  }

  const taxa = formatarMoeda(cambio.venda, 'BRL')
  const data = formatarDataCurta(cambio.data)
  const variacao = cambio.variacao ?? null
  const classeDaVariacao = classeDe(variacao)

  return (
    <span className={estilos.cotacao} title={EXPLICACAO}>
      <span className={estilos.longa}>
        US$ 1 = <span className={estilos.valor}>{taxa}</span>
        {variacao === null ? null : (
          <>
            {' '}
            <span className={classeDaVariacao}>{formatarPorcentagem(variacao, { sinal: true })}</span>
          </>
        )}{' '}
        · PTAX de {data}
      </span>
      <span className={estilos.curta}>
        USD <span className={estilos.valor}>{taxa}</span> · {data}
      </span>
      <span className="somente-leitor">. {EXPLICACAO}</span>
    </span>
  )
}
