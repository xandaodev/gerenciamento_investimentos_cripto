import { formatarMoeda, formatarPreco } from '../formatacao/formatacao'
import { useConversao } from './conversao'

interface Propriedades {
  // valor da API, em USDT (texto decimal)
  readonly valorEmDolar: string
  // preco: 4 casas abaixo de 50; valor: sempre 2 casas
  readonly tipo?: 'valor' | 'preco'
  readonly sinal?: boolean
}

// Valor monetário já convertido para a moeda exibida e formatado. Sem a PTAX
// (em BRL), mostra um traço com a explicação, nunca um valor errado.
export function ValorEmMoeda({ valorEmDolar, tipo = 'valor', sinal = false }: Propriedades) {
  const { moeda, converter } = useConversao()
  const convertido = converter(valorEmDolar)

  if (convertido === null) {
    return (
      <span className="numero" title="Cotação do dólar indisponível">
        <span aria-hidden="true">—</span>
        <span className="somente-leitor">valor em reais indisponível: falta a cotação do dólar</span>
      </span>
    )
  }

  const formatar = tipo === 'preco' ? formatarPreco : formatarMoeda
  return <span className="numero">{formatar(convertido, moeda, { sinal })}</span>
}
