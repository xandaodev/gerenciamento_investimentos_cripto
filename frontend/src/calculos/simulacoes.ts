// As contas das Simulações (etapa 2.10, BUSINESS_RULES §22.8), com as mesmas
// regras do backend (decisões F e AA): a tela calcula na hora, sem chamar a
// API, e o backend tem as mesmas funções. Os casos de
// contratos/simulacoes/nova-compra.json e preco-alvo.json conferem estas contas
// e as do Java (CarteiraService.simularDCA e simularPrecoAlvo). A venda parcial
// é a venda do replay (aplicarVenda, em posicao.ts), sem taxa.
//
// Todas partem da posição exata (saldo e custoTotal do resumo do /api/v1), e
// não do preço médio arredondado.
import { Decimal, type ValorDecimal } from '../formatacao/decimal'
import { Exato, percentual } from './aritmetica'
import { precoMedio, type Posicao } from './posicao'

// As quantidades e o novo preço médio da nova compra saem com 18 casas, a
// escala das colunas do banco
const CASAS_DA_QUANTIDADE = 18

// ---------------------------------------------------------------------------
// Nova compra (o simulador de DCA, BUSINESS_RULES §23)

export interface SimulacaoDeNovaCompra {
  // aporte ÷ preço, com 18 casas
  readonly qtdComprada: Decimal
  readonly saldoAtual: Decimal
  // saldo + quantidade comprada, com 18 casas
  readonly novoSaldoTotal: Decimal
  // custo da posição + aporte, exato: o total investido depois da compra
  readonly novoCusto: Decimal
  // nulo sem posição
  readonly pmAtual: Decimal | null
  // novo custo ÷ novo saldo, com 18 casas
  readonly novoPM: Decimal
  // variação do preço médio, em percentual; nula sem posição
  readonly diferencaPM: Decimal | null
  // quanto o preço precisa variar, a partir do preço da compra, para chegar
  // ao novo preço médio (o ponto de equilíbrio), em percentual
  readonly valorizacaoNecessaria: Decimal
}

// O efeito de comprar `aporte` dólares a `preco` no preço médio, como o
// CarteiraService.simularDCA. Nula com aporte ou preço que não seja positivo
// (o backend recusaria)
export function simularNovaCompra(
  posicao: Posicao,
  aporte: ValorDecimal,
  preco: ValorDecimal,
): SimulacaoDeNovaCompra | null {
  const valorDoAporte = new Decimal(aporte)
  const precoDaCompra = new Decimal(preco)
  if (!valorDoAporte.greaterThan(0) || !precoDaCompra.greaterThan(0)) return null

  const temPosicao = posicao.saldo.greaterThan(0)
  // as divisões do simulador: 34 dígitos, HALF_UP (o Decimal da formatação)
  const qtdComprada = valorDoAporte.dividedBy(precoDaCompra)
  const novoSaldo = new Exato(posicao.saldo).plus(qtdComprada)
  const novoCusto = new Exato(posicao.custoTotal).plus(valorDoAporte)
  const novoPM = new Decimal(novoCusto).dividedBy(novoSaldo)
  // a diferença usa o preço médio exato (34 dígitos), e não o arredondado
  const pmExato = temPosicao ? new Decimal(posicao.custoTotal).dividedBy(posicao.saldo) : null

  return {
    qtdComprada: qtdComprada.toDecimalPlaces(CASAS_DA_QUANTIDADE, Decimal.ROUND_HALF_UP),
    saldoAtual: posicao.saldo,
    novoSaldoTotal: new Decimal(novoSaldo).toDecimalPlaces(CASAS_DA_QUANTIDADE, Decimal.ROUND_HALF_UP),
    novoCusto: new Decimal(novoCusto),
    pmAtual: temPosicao ? precoMedio(posicao) : null,
    novoPM: novoPM.toDecimalPlaces(CASAS_DA_QUANTIDADE, Decimal.ROUND_HALF_UP),
    diferencaPM: pmExato === null ? null : percentual(new Exato(novoPM).minus(pmExato), pmExato),
    valorizacaoNecessaria: percentual(new Exato(novoPM).minus(precoDaCompra), precoDaCompra),
  }
}

// ---------------------------------------------------------------------------
// Preço-alvo (BUSINESS_RULES §24 e §24.1)

export interface SimulacaoDePrecoAlvo {
  // saldo × alvo − custo: o resultado de vender tudo no alvo
  readonly lucro: Decimal
  // lucro ÷ custo, em percentual; nulo sem custo (não acontece: com saldo, o
  // custo é positivo; o backend daria erro na divisão por zero)
  readonly percentual: Decimal | null
  // saldo × alvo
  readonly valorNoAlvo: Decimal
  // saldo × preço de hoje; nulo sem cotação
  readonly valorAtual: Decimal | null
  // quanto o alvo está acima (ou abaixo) do preço de hoje, em percentual; nula
  // sem cotação
  readonly distanciaPercentual: Decimal | null
  // valor no alvo − valor de hoje; nulo sem cotação
  readonly ganhoSobreHoje: Decimal | null
}

// O resultado de vender todo o saldo no preço-alvo, como o
// CarteiraService.simularPrecoAlvo. Nula sem saldo ou com alvo que não seja
// positivo (o backend recusaria). Sem cotação (precoAtual nulo), só o
// resultado sobre o custo
export function simularPrecoAlvo(
  posicao: Posicao,
  precoAlvo: ValorDecimal,
  precoAtual: ValorDecimal | null,
): SimulacaoDePrecoAlvo | null {
  const alvo = new Decimal(precoAlvo)
  if (!posicao.saldo.greaterThan(0) || !alvo.greaterThan(0)) return null

  const valorNoAlvo = new Exato(posicao.saldo).times(alvo)
  const lucro = valorNoAlvo.minus(posicao.custoTotal)
  const atual = precoAtual === null ? null : new Decimal(precoAtual)
  const valorAtual = atual === null ? null : new Exato(posicao.saldo).times(atual)

  return {
    lucro: new Decimal(lucro),
    // com saldo, o custo é sempre positivo (preço e quantidade são); o nulo só
    // evita um Infinity na tela se não for
    percentual: posicao.custoTotal.greaterThan(0) ? percentual(lucro, posicao.custoTotal) : null,
    valorNoAlvo: new Decimal(valorNoAlvo),
    valorAtual: valorAtual === null ? null : new Decimal(valorAtual),
    distanciaPercentual: atual?.greaterThan(0) === true ? percentual(new Exato(alvo).minus(atual), atual) : null,
    ganhoSobreHoje: valorAtual === null ? null : new Decimal(valorNoAlvo.minus(valorAtual)),
  }
}

// O preço de um atalho (−20%, +25%…): a cotação × (1 + percentual ÷ 100),
// exato. Com mais de 18 casas (uma cotação já com 17 ou 18), arredonda para as
// 18 que o campo aceita
export function precoDoAtalho(precoAtual: ValorDecimal, percentualDoAtalho: number): Decimal {
  const preco = new Exato(precoAtual).times(new Exato(100).plus(percentualDoAtalho)).dividedBy(100)
  return new Decimal(preco.toDecimalPlaces(CASAS_DA_QUANTIDADE, Decimal.ROUND_HALF_UP))
}

// ---------------------------------------------------------------------------
// Venda parcial

// A quantidade de uma fatia da posição: saldo × percentual ÷ 100, cortada para
// baixo nas 18 casas da coluna, como a quantidade tirada do valor total na
// Nova transação (decisão AW): nunca passa da fatia escolhida, e 100% é o saldo
// exato. Pode dar zero numa posição de poucas casas
export function quantidadeDaFatia(saldo: ValorDecimal, percentualDaFatia: number): Decimal {
  const quantidade = new Exato(saldo).times(percentualDaFatia).dividedBy(100)
  return new Decimal(quantidade.toDecimalPlaces(CASAS_DA_QUANTIDADE, Decimal.ROUND_DOWN))
}
