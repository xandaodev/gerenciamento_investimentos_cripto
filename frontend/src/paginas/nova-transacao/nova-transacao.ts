// Regras da Nova transação (etapa 2.9a, BUSINESS_RULES §22.6) sem React: a
// leitura e a validação dos campos, a quantidade a partir do valor total, a
// data com o fuso do navegador, o que vai para a API e a prévia.
//
// A validação repete as regras do backend (TransacaoV1RequestDTO e
// CarteiraService) para a pessoa ver o erro ao lado do campo antes de enviar.
// Quem decide continua sendo o backend: a venda sem saldo na data (400) e a
// transação que quebra uma posterior (409) só ele sabe.
import { CadastrarTransacaoBody } from '../../api/gerado/zod/criptovision.zod'
import type { DadosDaTransacao, TransacaoDoUsuario } from '../../api/gerado/modelos'
import { aplicarCompra, aplicarVenda, precoMedio, valorBruto, type Posicao } from '../../calculos/posicao'
import { Decimal } from '../../formatacao/decimal'
import { formatarPreco, formatarQuantidade } from '../../formatacao/formatacao'
import { digitosDe, lerNumeroDigitado, paraAApi, paraOCampo, problemaDoNumero } from '../../formularios/numero-digitado'

export type TipoDaTransacao = 'COMPRA' | 'VENDA'
export type InformarPor = 'quantidade' | 'total'

// Os campos como o formulário os guarda: texto, como foram digitados
export interface CamposDaTransacao {
  readonly tipo: TipoDaTransacao
  readonly ticker: string
  readonly informarPor: InformarPor
  readonly quantidade: string
  readonly valorTotal: string
  readonly precoUnitario: string
  readonly taxa: string
  // datetime-local, no fuso do navegador ("2026-11-27T10:42")
  readonly data: string
  readonly corretora: string
}

export type CampoDaTransacao = keyof CamposDaTransacao

// Limites do backend (@Digits integer = 20, fraction = 18 e o DECIMAL(38, 18))
export const CASAS_MAXIMAS = 18
const DIGITOS_INTEIROS_MAXIMOS = 20
const TICKER_MAXIMO = 20
const CORRETORA_MAXIMA = 60
const TICKER = /^[A-Z0-9]+$/
// eslint-disable-next-line no-control-regex -- é justamente o que a corretora não pode ter
const CARACTERE_DE_CONTROLE = /[\x00-\x1F\x7F]/

// A primeira data aceita (CarteiraService.CRIACAO_DO_BITCOIN, em UTC) e a
// folga para o relógio do navegador estar um pouco adiantado
export const CRIACAO_DO_BITCOIN = new Date(Date.UTC(2009, 0, 3))
const TOLERANCIA_DO_RELOGIO_MS = 60_000

// ---------------------------------------------------------------------------
// Ticker

// Como o backend guarda o ticker: sem espaços, em maiúsculas
export function normalizarTicker(texto: string): string {
  return texto.trim().toUpperCase()
}

export function tickerValido(texto: string): boolean {
  const ticker = normalizarTicker(texto)
  return ticker.length > 0 && ticker.length <= TICKER_MAXIMO && TICKER.test(ticker)
}

function problemaDoTicker(texto: string): string | null {
  const ticker = normalizarTicker(texto)
  if (ticker === '') return 'Escolha o ativo.'
  if (ticker.length > TICKER_MAXIMO) return `Use no máximo ${String(TICKER_MAXIMO)} caracteres.`
  if (!TICKER.test(ticker)) return 'Use só letras e números, como BTC.'
  return null
}

// ---------------------------------------------------------------------------
// Data e hora

const DATA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/

function doisDigitos(numero: number): string {
  return String(numero).padStart(2, '0')
}

// Um Date no formato do datetime-local, no fuso do navegador, até o minuto
export function paraOCampoDeData(data: Date): string {
  return (
    `${String(data.getFullYear())}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}` +
    `T${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`
  )
}

// O instante de um valor do datetime-local, no fuso do navegador. Nulo se
// incompleto. Uma hora que não existe (o começo do horário de verão) cai na
// hora seguinte, como o navegador faz
export function instanteDoCampo(valor: string): Date | null {
  const partes = DATA_LOCAL.exec(valor)
  if (!partes) return null
  const [, ano = '', mes = '', dia = '', hora = '', minuto = '', segundo = '0'] = partes
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia), Number(hora), Number(minuto), Number(segundo))
  return Number.isNaN(data.getTime()) ? null : data
}

// O instante em ISO 8601 com o deslocamento do fuso naquela data
// ("2026-11-27T10:42:00-03:00"), como o contrato pede
export function comFuso(data: Date): string {
  const deslocamento = -data.getTimezoneOffset()
  const sinal = deslocamento < 0 ? '-' : '+'
  const absoluto = Math.abs(deslocamento)
  return (
    `${paraOCampoDeData(data)}:${doisDigitos(data.getSeconds())}` +
    `${sinal}${doisDigitos(Math.floor(absoluto / 60))}:${doisDigitos(absoluto % 60)}`
  )
}

function problemaDaData(valor: string, agora: Date): string | null {
  const data = instanteDoCampo(valor)
  if (data === null) return 'Escolha a data e a hora.'
  if (data.getTime() > agora.getTime() + TOLERANCIA_DO_RELOGIO_MS) return 'A data não pode estar no futuro.'
  if (data.getTime() < CRIACAO_DO_BITCOIN.getTime()) {
    return 'A data não pode ser anterior a 03/01/2009, quando o Bitcoin foi criado.'
  }
  return null
}

// ---------------------------------------------------------------------------
// Números

interface OpcoesDoNumero {
  // a taxa pode ser zero; quantidade, preço e total não
  readonly podeSerZero?: boolean
  readonly casas?: number
  readonly inteiros?: number
}

// O valor total não vai para a API (só a quantidade tirada dele), e o
// equivalente exato de quantidade × preço tem até 18 + 18 casas e 20 + 20
// dígitos inteiros: trocar de modo nunca pode ser recusado nem arredondado
const LIMITES_DO_TOTAL = { casas: 2 * CASAS_MAXIMAS, inteiros: 2 * DIGITOS_INTEIROS_MAXIMOS } as const

function problemaDoValor(
  texto: string,
  { podeSerZero = false, casas: casasMaximas = CASAS_MAXIMAS, inteiros: inteirosMaximos = DIGITOS_INTEIROS_MAXIMOS }: OpcoesDoNumero = {},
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

// Divisão com folga e para baixo: a quantidade truncada nunca passa do valor
// que a pessoa digitou (nem do saldo, numa venda de tudo pelo valor)
const DivisaoParaBaixo = Decimal.clone({ precision: 200, rounding: Decimal.ROUND_DOWN })

// Quantidade a partir do valor total: total ÷ preço, cortada nas 18 casas da
// coluna. É ela que vai para a API, e a prévia a mostra inteira
export function quantidadeDoTotal(total: Decimal, preco: Decimal): Decimal {
  return new Decimal(
    new DivisaoParaBaixo(total).dividedBy(preco).toDecimalPlaces(CASAS_MAXIMAS, Decimal.ROUND_DOWN),
  )
}

// A quantidade que será gravada: a digitada ou a tirada do total. Nula se os
// campos de que ela depende ainda não são números válidos
export function quantidadeDosCampos(campos: CamposDaTransacao): Decimal | null {
  if (campos.informarPor === 'quantidade') {
    return problemaDoValor(campos.quantidade) === null ? lerNumeroDigitado(campos.quantidade) : null
  }
  if (problemaDoValor(campos.valorTotal, LIMITES_DO_TOTAL) !== null || problemaDoValor(campos.precoUnitario) !== null) {
    return null
  }
  const total = lerNumeroDigitado(campos.valorTotal)
  const preco = lerNumeroDigitado(campos.precoUnitario)
  return total === null || preco === null ? null : quantidadeDoTotal(total, preco)
}

// O campo do outro modo, com o equivalente exato do que já foi digitado: o
// total é quantidade × preço sem arredondar, e total ÷ preço volta à mesma
// quantidade. Nulo se a quantidade ou o preço ainda não são números válidos
export function equivalenteNoOutroModo(campos: CamposDaTransacao): Partial<CamposDaTransacao> | null {
  const quantidade = quantidadeDosCampos(campos)
  if (quantidade === null) return null
  if (campos.informarPor === 'quantidade') {
    const preco = problemaDoValor(campos.precoUnitario) === null ? lerNumeroDigitado(campos.precoUnitario) : null
    if (preco === null) return null
    return { valorTotal: paraOCampo(valorBruto({ quantidade, precoUnitario: preco })) }
  }
  return { quantidade: paraOCampo(quantidade) }
}

// Um preço a mais de 50% da cotação de hoje (para cima ou para baixo) ganha um
// aviso, sem bloquear: numa data antiga é normal, mas no dia é quase sempre o
// separador trocado (68.420 lido como 68,42, decisão AU)
export function avisoDoPreco(precoDigitado: string, cotacao: string | undefined): string | null {
  if (cotacao === undefined || problemaDoValor(precoDigitado) !== null) return null
  const preco = lerNumeroDigitado(precoDigitado)
  const referencia = new Decimal(cotacao)
  if (preco === null || !referencia.greaterThan(0)) return null
  const razao = preco.dividedBy(referencia)
  if (razao.greaterThanOrEqualTo('0.5') && razao.lessThanOrEqualTo('1.5')) return null
  return (
    `Bem longe da cotação de hoje (${formatarPreco(referencia, 'USD')}). Numa data antiga, tudo bem; ` +
    'senão, confira o separador: vírgula e ponto valem como casas decimais.'
  )
}

function taxaDosCampos(campos: CamposDaTransacao): Decimal {
  return campos.taxa.trim() === '' ? new Decimal(0) : (lerNumeroDigitado(campos.taxa) ?? new Decimal(0))
}

// ---------------------------------------------------------------------------
// Validação

export interface ContextoDaValidacao {
  readonly agora: Date
  // o valor do campo de data quando o formulário abriu: sem mudança, a data
  // não vai para a API, e vale o momento do registro (hora do servidor)
  readonly dataInicial: string
  // o saldo de hoje no ativo; nulo enquanto não se sabe (ainda carregando)
  readonly saldo: Decimal | null
}

export type ErrosDaTransacao = Partial<Record<CampoDaTransacao, string>>

export type ResultadoDaValidacao =
  | { readonly valida: true; readonly dados: DadosDaTransacao }
  | { readonly valida: false; readonly erros: ErrosDaTransacao }

// O campo que mostra a quantidade (a digitada ou o total de onde ela sai)
export function campoDaQuantidade(informarPor: InformarPor): 'quantidade' | 'valorTotal' {
  return informarPor === 'quantidade' ? 'quantidade' : 'valorTotal'
}

function problemaDoSaldo(ticker: string, quantidade: Decimal, saldo: Decimal): string | null {
  if (!quantidade.greaterThan(saldo)) return null
  // uma venda acima do saldo de hoje deixaria o saldo final negativo: não há
  // data em que ela caiba. Na edição, o saldo sem a transação editada pode
  // ser negativo (uma compra de que as vendas seguintes dependem)
  if (!saldo.greaterThan(0)) return `Você não tem ${ticker} para vender.`
  return `Você tem só ${formatarQuantidade(saldo, CASAS_MAXIMAS)} ${ticker}.`
}

export function validarTransacao(campos: CamposDaTransacao, contexto: ContextoDaValidacao): ResultadoDaValidacao {
  const erros: ErrosDaTransacao = {}
  const registrar = (campo: CampoDaTransacao, problema: string | null) => {
    if (problema !== null) erros[campo] = problema
  }

  const ticker = normalizarTicker(campos.ticker)
  registrar('ticker', problemaDoTicker(campos.ticker))
  registrar('precoUnitario', problemaDoValor(campos.precoUnitario))
  const campoQuantidade = campoDaQuantidade(campos.informarPor)
  registrar(
    campoQuantidade,
    campos.informarPor === 'quantidade'
      ? problemaDoValor(campos.quantidade)
      : problemaDoValor(campos.valorTotal, LIMITES_DO_TOTAL),
  )
  if (campos.taxa.trim() !== '') registrar('taxa', problemaDoValor(campos.taxa, { podeSerZero: true }))
  const dataMudou = campos.data !== contexto.dataInicial
  if (dataMudou) registrar('data', problemaDaData(campos.data, contexto.agora))
  const corretora = campos.corretora.trim()
  if (corretora.length > CORRETORA_MAXIMA) {
    registrar('corretora', `Use no máximo ${String(CORRETORA_MAXIMA)} caracteres.`)
  } else if (CARACTERE_DE_CONTROLE.test(corretora)) {
    registrar('corretora', 'A corretora não pode ter caracteres de controle.')
  }

  const quantidade = quantidadeDosCampos(campos)
  const preco = lerNumeroDigitado(campos.precoUnitario)
  if (quantidade !== null && erros[campoQuantidade] === undefined) {
    if (quantidade.isZero()) {
      registrar(campoQuantidade, 'O valor é pequeno demais para este preço: a quantidade ficaria zero.')
    } else if (digitosDe(quantidade).inteiros > DIGITOS_INTEIROS_MAXIMOS) {
      registrar(campoQuantidade, 'O valor é grande demais para este preço.')
    } else if (campos.tipo === 'VENDA' && contexto.saldo !== null && erros.ticker === undefined) {
      registrar(campoQuantidade, problemaDoSaldo(ticker, quantidade, contexto.saldo))
    }
  }
  const taxa = taxaDosCampos(campos)
  if (
    campos.tipo === 'VENDA' &&
    erros.taxa === undefined &&
    quantidade !== null &&
    preco !== null &&
    erros.precoUnitario === undefined &&
    taxa.greaterThan(valorBruto({ quantidade, precoUnitario: preco }))
  ) {
    registrar('taxa', 'A taxa da venda não pode ser maior que o valor da venda (quantidade × preço).')
  }

  if (Object.keys(erros).length > 0 || quantidade === null || preco === null) {
    return { valida: false, erros }
  }

  const instante = dataMudou ? instanteDoCampo(campos.data) : null
  const dados: DadosDaTransacao = {
    tipo: campos.tipo,
    ticker,
    quantidade: paraAApi(quantidade),
    precoUnitario: paraAApi(preco),
    taxa: paraAApi(taxa),
    data: instante === null ? null : comFuso(instante),
    corretora: corretora === '' ? null : corretora,
  }
  // a última conferência é o schema do contrato (o Zod gerado do OpenAPI)
  CadastrarTransacaoBody.parse(dados)
  return { valida: true, dados }
}

// ---------------------------------------------------------------------------
// Prévia

export interface PosicaoAtual {
  readonly posicao: Posicao
  // a data da transação mais recente do ativo (UTC), nula sem transações
  readonly ultimaTransacaoEm: string | null
}

export type EfeitoDaPrevia =
  | { readonly tipo: 'compra'; readonly precoMedioNovo: Decimal; readonly precoMedioAnterior: Decimal | null }
  | {
      readonly tipo: 'venda'
      readonly lucroRealizado: Decimal
      readonly valorRecebido: Decimal
      readonly saldoQueFica: Decimal
    }
  // venda acima do saldo de hoje: o erro aparece no campo
  | { readonly tipo: 'sem-saldo' }
  // a data fica antes da última transação do ativo: o efeito depende das
  // operações seguintes, e só o backend, refazendo o histórico, sabe
  | { readonly tipo: 'data-anterior'; readonly ultimaTransacaoEm: string }
  // a posição de hoje ainda não chegou (ou não pôde ser carregada)
  | { readonly tipo: 'sem-posicao' }
  // edição: a transação já está na posição de hoje, e o efeito da mudança
  // depende de refazer o histórico do ativo, o que só o backend faz (decisão AX)
  | { readonly tipo: 'edicao' }

export interface Previa {
  // quantidade × preço, sem a taxa: o valorTotal que a API vai mostrar
  readonly total: Decimal
  readonly quantidade: Decimal
  readonly taxa: Decimal
  readonly efeito: EfeitoDaPrevia
}

// A prévia do que será gravado. Nula enquanto a quantidade ou o preço não são
// números válidos. A posição usada é a de hoje: vale para uma transação depois
// da última do ativo (o caso comum, inclusive sem mudar a data). Na edição, só
// o total, a quantidade e a taxa
export function calcularPrevia(
  campos: CamposDaTransacao,
  contexto: { readonly atual: PosicaoAtual | null; readonly dataInicial: string; readonly edicao?: boolean },
): Previa | null {
  const quantidade = quantidadeDosCampos(campos)
  const preco = problemaDoValor(campos.precoUnitario) === null ? lerNumeroDigitado(campos.precoUnitario) : null
  if (quantidade === null || preco === null || quantidade.isZero()) return null
  const taxaValida = campos.taxa.trim() === '' || problemaDoValor(campos.taxa, { podeSerZero: true }) === null
  const taxa = taxaValida ? taxaDosCampos(campos) : new Decimal(0)
  const operacao = { quantidade, precoUnitario: preco, taxa }
  const base = { total: valorBruto(operacao), quantidade, taxa }
  if (contexto.edicao === true) return { ...base, efeito: { tipo: 'edicao' } }

  const { atual } = contexto
  if (atual === null) return { ...base, efeito: { tipo: 'sem-posicao' } }

  const instante = campos.data === contexto.dataInicial ? null : instanteDoCampo(campos.data)
  if (
    instante !== null &&
    atual.ultimaTransacaoEm !== null &&
    instante.getTime() < new Date(atual.ultimaTransacaoEm).getTime()
  ) {
    return { ...base, efeito: { tipo: 'data-anterior', ultimaTransacaoEm: atual.ultimaTransacaoEm } }
  }

  if (campos.tipo === 'COMPRA') {
    const depois = aplicarCompra(atual.posicao, operacao)
    return {
      ...base,
      efeito: {
        tipo: 'compra',
        precoMedioNovo: precoMedio(depois) ?? new Decimal(0),
        precoMedioAnterior: precoMedio(atual.posicao),
      },
    }
  }
  const venda = aplicarVenda(atual.posicao, operacao)
  if (venda === null) return { ...base, efeito: { tipo: 'sem-saldo' } }
  return {
    ...base,
    efeito: {
      tipo: 'venda',
      lucroRealizado: venda.lucroRealizado,
      valorRecebido: venda.valorRecebido,
      saldoQueFica: venda.posicao.saldo,
    },
  }
}

// ---------------------------------------------------------------------------
// Edição (etapa 2.9b, BUSINESS_RULES §22.7)

// Os campos do formulário com uma transação registrada: os números exatos,
// como a API os guarda, e a data no fuso do navegador, até o minuto. Sem
// mudar a data, ela não é enviada e a transação mantém a que tinha, com os
// segundos
export function camposDaTransacao(transacao: TransacaoDoUsuario): CamposDaTransacao {
  const taxa = new Decimal(transacao.taxa ?? '0')
  return {
    tipo: transacao.tipo === 'VENDA' ? 'VENDA' : 'COMPRA',
    ticker: normalizarTicker(transacao.ticker ?? ''),
    informarPor: 'quantidade',
    quantidade: paraOCampo(new Decimal(transacao.quantidade ?? '0')),
    valorTotal: '',
    precoUnitario: paraOCampo(new Decimal(transacao.precoUnitario ?? '0')),
    taxa: taxa.isZero() ? '' : paraOCampo(taxa),
    data: transacao.data === undefined ? '' : paraOCampoDeData(new Date(transacao.data)),
    corretora: transacao.corretora ?? '',
  }
}

export interface SaldoDisponivel {
  // o saldo de hoje no ativo, sem o efeito da transação editada
  readonly saldo: Decimal
  // se a transação editada é deste ativo (e foi descontada)
  readonly semAEditada: boolean
}

// O saldo que uma venda pode usar: o de hoje e, na edição, sem a transação
// editada (uma compra sai, uma venda volta). Somas de quantidades, exatas: se
// a venda passa disso, o saldo final ficaria negativo. A transação é achada
// pelo id entre as do ativo, então um nome que vira ticker (bitcoin → BTC)
// também a encontra
export function saldoDisponivel(
  saldoDeHoje: Decimal,
  transacoesDoAtivo: readonly TransacaoDoUsuario[] | undefined,
  idEditada: number | null,
): SaldoDisponivel {
  const editada = idEditada === null ? undefined : transacoesDoAtivo?.find((transacao) => transacao.id === idEditada)
  if (editada === undefined) return { saldo: saldoDeHoje, semAEditada: false }
  const quantidade = new Decimal(editada.quantidade ?? '0')
  return {
    saldo: editada.tipo === 'VENDA' ? saldoDeHoje.plus(quantidade) : saldoDeHoje.minus(quantidade),
    semAEditada: true,
  }
}

// ---------------------------------------------------------------------------
// Depois de registrar

// A tela do ativo recebe, no estado da navegação, o que foi registrado, para
// confirmar com uma mensagem
export interface TransacaoRegistrada {
  readonly tipo: TipoDaTransacao
  readonly ticker: string
}

export function estadoDaTransacaoRegistrada(registrada: TransacaoRegistrada): { transacaoRegistrada: TransacaoRegistrada } {
  return { transacaoRegistrada: registrada }
}

export function transacaoRegistradaDe(estado: unknown): TransacaoRegistrada | null {
  if (typeof estado !== 'object' || estado === null || !('transacaoRegistrada' in estado)) return null
  const registrada = estado.transacaoRegistrada
  if (typeof registrada !== 'object' || registrada === null) return null
  const { tipo, ticker } = registrada as Record<string, unknown>
  if ((tipo !== 'COMPRA' && tipo !== 'VENDA') || typeof ticker !== 'string') return null
  return { tipo, ticker }
}

export function mensagemDaTransacaoRegistrada({ tipo, ticker }: TransacaoRegistrada): string {
  return `${tipo === 'VENDA' ? 'Venda' : 'Compra'} de ${ticker} registrada.`
}
