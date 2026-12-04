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

// Um Decimal no formato dos campos: notação simples e vírgula ("68420,5")
export function paraOCampo(valor: Decimal): string {
  return valor.toFixed().replace('.', ',')
}

// O texto que a API recebe: notação simples, com ponto ("68420.5")
export function paraAApi(valor: Decimal): string {
  return valor.toFixed()
}
