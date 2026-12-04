// Números digitados nos formulários (quantidade, preço, taxa), lidos como
// Decimal, nunca como number (decisão AU, BUSINESS_RULES §22.6).
//
// A vírgula é o separador decimal do pt-BR, mas quem copia um preço da Binance
// cola com ponto. Os dois valem como separador decimal, e só um por número:
// separador de milhar não existe. "68.420" é 68,42, não 68 mil, e a prévia da
// transação mostra o total para a pessoa conferir. Um número com dois
// separadores ("68.420,50") é recusado com uma mensagem, em vez de adivinhado.
import { Decimal } from '../formatacao/decimal'

const NUMERO = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/

// Nulo se o texto não é um número sem sinal (vazio, letras, dois separadores)
export function lerNumeroDigitado(texto: string): Decimal | null {
  const limpo = texto.trim()
  if (!NUMERO.test(limpo)) return null
  return new Decimal(limpo.replace(',', '.'))
}

// O que o texto tem de errado, para a mensagem do campo; nulo se está certo
export function problemaDoNumero(texto: string): string | null {
  const limpo = texto.trim()
  if (limpo === '') return 'Preencha este campo.'
  if (NUMERO.test(limpo)) return null
  if (/^[\d.,]+$/.test(limpo)) return 'Use só um separador, o das casas decimais, sem separar os milhares.'
  return 'Digite só números, com vírgula ou ponto nas casas decimais.'
}

// Dígitos antes e depois da vírgula, para os limites do backend (@Digits
// integer = 20, fraction = 18)
export function digitosDe(valor: Decimal): { inteiros: number; casas: number } {
  const inteiros = valor.abs().truncated().toFixed().replace(/^0+/, '').length
  return { inteiros, casas: valor.decimalPlaces() }
}

// Limites do backend para quantidades, preços, taxas e os valores dos
// simuladores (@Digits integer = 20, fraction = 18 e o DECIMAL(38, 18))
export const CASAS_MAXIMAS = 18
export const DIGITOS_INTEIROS_MAXIMOS = 20

export interface OpcoesDoValor {
  // a taxa pode ser zero; quantidade, preço e os valores simulados não
  readonly podeSerZero?: boolean
  readonly casas?: number
  readonly inteiros?: number
}

// O que um valor digitado tem de errado (formato, zero, casas e dígitos
// demais), para a mensagem do campo; nulo se está certo
export function problemaDoValor(
  texto: string,
  { podeSerZero = false, casas: casasMaximas = CASAS_MAXIMAS, inteiros: inteirosMaximos = DIGITOS_INTEIROS_MAXIMOS }: OpcoesDoValor = {},
): string | null {
  const problema = problemaDoNumero(texto)
  if (problema !== null) return problema
  const valor = lerNumeroDigitado(texto) ?? new Decimal(0)
  if (!podeSerZero && !valor.greaterThan(0)) return 'Digite um valor maior que zero.'
  const { inteiros, casas } = digitosDe(valor)
  if (casas > casasMaximas) return `Use no máximo ${String(casasMaximas)} casas decimais.`
  if (inteiros > inteirosMaximos) {
    return `Use no máximo ${String(inteirosMaximos)} dígitos antes da vírgula.`
  }
  return null
}

// O valor de um campo que passou no problemaDoValor; nulo se não passou
export function valorDoCampo(texto: string, opcoes: OpcoesDoValor = {}): Decimal | null {
  return problemaDoValor(texto, opcoes) === null ? lerNumeroDigitado(texto) : null
}

// Um Decimal no formato dos campos: notação simples e vírgula ("68420,5")
export function paraOCampo(valor: Decimal): string {
  return valor.toFixed().replace('.', ',')
}

// O texto que a API recebe: notação simples, com ponto ("68420.5")
export function paraAApi(valor: Decimal): string {
  return valor.toFixed()
}
