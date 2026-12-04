// A posição de um ativo depois de uma compra ou de uma venda, com as mesmas
// contas do replay do backend (Moeda e CarteiraService.processarTransacao,
// BUSINESS_RULES §2 e §21). Servem à prévia da Nova transação (2.9a) e à venda
// parcial das Simulações (2.10). O backend continua sendo quem grava: a prévia
// só antecipa o resultado. Os casos de contratos/simulacoes/compra.json e
// venda.json conferem estas contas e as do Java.
//
// Para dar o mesmo número do backend até a última casa (aritmetica.ts):
// - somas, subtrações e multiplicações são exatas, como no BigDecimal sem
//   MathContext (o Decimal da formatação arredondaria cada uma a 34 dígitos);
// - a única divisão do replay (o custo que sobra numa venda parcial) usa 34
//   dígitos e HALF_UP, o PRECISAO_CUSTO do CarteiraService;
// - o preço médio é custo ÷ saldo com 18 casas e HALF_UP, só para exibir, e
//   nunca entra na conta seguinte.
import { Decimal, type ValorDecimal } from '../formatacao/decimal'
import { dividirComCasas, Exato } from './aritmetica'

export const ESCALA_DO_PRECO_MEDIO = 18

export interface Posicao {
  // quantidade em carteira
  readonly saldo: Decimal
  // custo das unidades em carteira, pelo preço pago, com as taxas, sem arredondar
  readonly custoTotal: Decimal
}

export interface Operacao {
  readonly quantidade: ValorDecimal
  readonly precoUnitario: ValorDecimal
  // em USDT; zero quando não informada
  readonly taxa: ValorDecimal
}

export const SEM_POSICAO: Posicao = { saldo: new Decimal(0), custoTotal: new Decimal(0) }

export function posicaoDe(saldo: ValorDecimal, custoTotal: ValorDecimal): Posicao {
  return { saldo: new Decimal(saldo), custoTotal: new Decimal(custoTotal) }
}

// Valor bruto da operação: quantidade × preço, sem a taxa (o valorTotal da API)
export function valorBruto(operacao: Pick<Operacao, 'quantidade' | 'precoUnitario'>): Decimal {
  return new Decimal(new Exato(operacao.quantidade).times(operacao.precoUnitario))
}

// Preço médio = custo ÷ saldo, 18 casas, HALF_UP; nulo sem saldo (o backend
// devolve zero, mas a tela mostra um traço: zero seria um preço inventado)
export function precoMedio(posicao: Posicao): Decimal | null {
  if (!posicao.saldo.greaterThan(0)) return null
  return dividirComCasas(posicao.custoTotal, posicao.saldo, ESCALA_DO_PRECO_MEDIO)
}

// Compra: o saldo soma a quantidade, e o custo soma quantidade × preço + taxa
export function aplicarCompra(posicao: Posicao, operacao: Operacao): Posicao {
  const custoDaCompra = new Exato(operacao.quantidade).times(operacao.precoUnitario).plus(operacao.taxa)
  return {
    saldo: new Decimal(new Exato(posicao.saldo).plus(operacao.quantidade)),
    custoTotal: new Decimal(new Exato(posicao.custoTotal).plus(custoDaCompra)),
  }
}

export interface ResultadoDaVenda {
  readonly posicao: Posicao
  // valor recebido líquido (bruto − taxa) − custo da parte vendida
  readonly lucroRealizado: Decimal
  // bruto − taxa
  readonly valorRecebido: Decimal
  // custo antes − custo que fica, exato
  readonly custoDaParteVendida: Decimal
}

// Venda: o custo que fica é proporcional ao saldo que fica (o preço médio não
// muda); a venda de tudo zera o custo. Nula se a quantidade passa do saldo: o
// backend recusaria (saldo insuficiente)
export function aplicarVenda(posicao: Posicao, operacao: Operacao): ResultadoDaVenda | null {
  const quantidade = new Exato(operacao.quantidade)
  if (quantidade.greaterThan(posicao.saldo)) return null
  const novoSaldo = new Exato(posicao.saldo).minus(quantidade)
  // a única divisão do replay: 34 dígitos, HALF_UP (Decimal da formatação)
  const custoRestante = novoSaldo.isZero()
    ? new Decimal(0)
    : new Decimal(new Exato(posicao.custoTotal).times(novoSaldo)).dividedBy(posicao.saldo)
  const custoDaParteVendida = new Exato(posicao.custoTotal).minus(custoRestante)
  const valorRecebido = quantidade.times(operacao.precoUnitario).minus(operacao.taxa)
  return {
    posicao: { saldo: new Decimal(novoSaldo), custoTotal: custoRestante },
    lucroRealizado: new Decimal(valorRecebido.minus(custoDaParteVendida)),
    valorRecebido: new Decimal(valorRecebido),
    custoDaParteVendida: new Decimal(custoDaParteVendida),
  }
}
