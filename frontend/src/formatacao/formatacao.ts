// Formatação de valores para a tela (DESIGN.md §3), sempre em pt-BR e sempre
// sobre Decimal: nenhum valor financeiro passa por number, nem pelo Intl, que
// converteria para number e perderia casas.
//
// - sinal de menos tipográfico (U+2212); "+" só quando pedido (PNL, variação)
// - um valor que arredonda para zero nunca leva sinal ("0,00", não "−0,00")
// - US$ e R$ separados do número por espaço sem quebra, como o Intl faz

import { Decimal, type ValorDecimal } from './decimal'

export type MoedaDeExibicao = 'BRL' | 'USD'

export const MENOS = '−'
const ESPACO_FIXO = ' '

const SIMBOLOS: Record<MoedaDeExibicao, string> = { BRL: 'R$', USD: 'US$' }

// preços abaixo deste valor, na moeda exibida, ganham 4 casas
const LIMITE_PRECO_COM_4_CASAS = new Decimal(50)

export interface OpcoesDeSinal {
  // mostra "+" nos valores positivos (o "−" dos negativos aparece sempre)
  readonly sinal?: boolean
}

function agruparMilhares(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// "45986.4" → "45.986,40" (casas fixas) ou "0.0412" → "0,0412" (casas livres)
function paraTexto(valorAbsoluto: Decimal, casas?: number): string {
  const texto = casas === undefined ? valorAbsoluto.toFixed() : valorAbsoluto.toFixed(casas)
  const [inteiro = '0', fracao] = texto.split('.')
  return fracao === undefined ? agruparMilhares(inteiro) : `${agruparMilhares(inteiro)},${fracao}`
}

function sinalDe(arredondado: Decimal, mostrarMais: boolean): string {
  if (arredondado.isZero()) return ''
  if (arredondado.isNegative()) return MENOS
  return mostrarMais ? '+' : ''
}

interface NumeroFormatado {
  readonly sinal: string
  readonly numero: string
}

function formatarComCasas(valor: ValorDecimal, casas: number, mostrarMais: boolean): NumeroFormatado {
  const arredondado = new Decimal(valor).toDecimalPlaces(casas)
  return { sinal: sinalDe(arredondado, mostrarMais), numero: paraTexto(arredondado.abs(), casas) }
}

// o sinal vem antes do símbolo: "−R$ 12,00", "+US$ 3,50"
function comSimbolo({ sinal, numero }: NumeroFormatado, moeda: MoedaDeExibicao): string {
  return `${sinal}${SIMBOLOS[moeda]}${ESPACO_FIXO}${numero}`
}

// Valor monetário com 2 casas: patrimônio, totais, PNL. "R$ 45.986,40"
export function formatarMoeda(valor: ValorDecimal, moeda: MoedaDeExibicao, opcoes: OpcoesDeSinal = {}): string {
  return comSimbolo(formatarComCasas(valor, 2, opcoes.sinal ?? false), moeda)
}

// Preço unitário: 4 casas abaixo de 50 na moeda exibida, 2 nos demais.
// "US$ 68.420,00", "US$ 16,4200"
export function formatarPreco(valor: ValorDecimal, moeda: MoedaDeExibicao, opcoes: OpcoesDeSinal = {}): string {
  const casas = new Decimal(valor).abs().lessThan(LIMITE_PRECO_COM_4_CASAS) ? 4 : 2
  return comSimbolo(formatarComCasas(valor, casas, opcoes.sinal ?? false), moeda)
}

// Porcentagem com 2 casas, a partir do valor já em pontos ("1.62" → "1,62%").
// Com sinal: "+1,62%", "−0,45%"
export function formatarPorcentagem(valor: ValorDecimal, opcoes: OpcoesDeSinal = {}): string {
  const { sinal, numero } = formatarComCasas(valor, 2, opcoes.sinal ?? false)
  return `${sinal}${numero}%`
}

// Número sem símbolo, com casas fixas: "45.986,40". Serve aos eixos dos
// gráficos, onde o símbolo da moeda repetido em cada marca só ocuparia espaço
export function formatarNumero(valor: ValorDecimal, casas = 2): string {
  const { sinal, numero } = formatarComCasas(valor, casas, false)
  return `${sinal}${numero}`
}

// Quantidade de um ativo: até 8 casas, sem zeros à direita. "0,0412", "1.234,5"
export function formatarQuantidade(valor: ValorDecimal, casasMaximas = 8): string {
  const arredondado = new Decimal(valor).toDecimalPlaces(casasMaximas)
  return sinalDe(arredondado, false) + paraTexto(arredondado.abs())
}

const DATA_ISO = /^(\d{4})-(\d{2})-(\d{2})$/

// Data sem hora da API ("2026-12-02"), sem passar por Date: um Date em UTC
// mostraria o dia anterior no fuso de Brasília
export function formatarData(data: string): string {
  const partes = DATA_ISO.exec(data)
  if (!partes) return data
  const [, ano, mes, dia] = partes
  return `${dia ?? ''}/${mes ?? ''}/${ano ?? ''}`
}

// "2026-12-02" → "02/12"
export function formatarDataCurta(data: string): string {
  const partes = DATA_ISO.exec(data)
  if (!partes) return data
  const [, , mes, dia] = partes
  return `${dia ?? ''}/${mes ?? ''}`
}
