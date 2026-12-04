// Regras da tela de Ativos sem React: a lista lateral, o ativo aberto por
// padrão, os intervalos das velas e os rótulos. Nenhum cálculo financeiro: os
// valores vêm prontos do resumo e do detalhe do /api/v1.
import type {
  ObterVelasIntervalo,
  PosicaoDaCarteira,
  PosicaoEncerrada,
  ResumoDaCarteira,
  TransacaoDoUsuario,
  TransacaoDoUsuarioOrigem,
  Vela,
} from '../../api/gerado/modelos'
import { extremos, ordenarPorValor } from '../../carteira/carteira'
import { Decimal } from '../../formatacao/decimal'
import { formatarNumero, formatarPreco } from '../../formatacao/formatacao'

export interface IntervaloDasVelas {
  readonly valor: ObterVelasIntervalo
  // o texto do chip (DESIGN.md: 15m, 1h, 4h, 1D, 1S, 1M)
  readonly rotulo: string
  // "Velas de 4 horas", para a descrição do gráfico
  readonly nome: string
  // velas de horas e minutos: no fuso de quem vê, com a hora no eixo
  readonly comHora: boolean
  // quanto tempo as velas valem antes de buscar de novo (o backend guarda de
  // 30 segundos no 15m a 30 minutos no 1M; abaixo de 1 minuto não vale a pena)
  readonly validadeMs: number
}

const MINUTO_MS = 60_000

// O gráfico abre nas velas diárias: o dia UTC da Binance, como na Visão geral
const DIARIAS: IntervaloDasVelas = {
  valor: '1d',
  rotulo: '1D',
  nome: 'Velas diárias',
  comHora: false,
  validadeMs: 5 * MINUTO_MS,
}
export const INTERVALO_PADRAO = DIARIAS

export const INTERVALOS: readonly IntervaloDasVelas[] = [
  { valor: '15m', rotulo: '15m', nome: 'Velas de 15 minutos', comHora: true, validadeMs: MINUTO_MS },
  { valor: '1h', rotulo: '1h', nome: 'Velas de 1 hora', comHora: true, validadeMs: MINUTO_MS },
  { valor: '4h', rotulo: '4h', nome: 'Velas de 4 horas', comHora: true, validadeMs: 2 * MINUTO_MS },
  DIARIAS,
  { valor: '1w', rotulo: '1S', nome: 'Velas semanais', comHora: false, validadeMs: 15 * MINUTO_MS },
  { valor: '1M', rotulo: '1M', nome: 'Velas mensais', comHora: false, validadeMs: 30 * MINUTO_MS },
]

// quantas velas o gráfico mostra (o backend guarda 500 por intervalo)
export const QUANTIDADE_DE_VELAS = 90

// o intervalo fica na URL (?intervalo=4h), para sobreviver a recarregar a página
// e à troca de ativo; um valor desconhecido volta ao padrão
export const PARAMETRO_DO_INTERVALO = 'intervalo'

export function intervaloDaBusca(valor: string | null): IntervaloDasVelas {
  return INTERVALOS.find((intervalo) => intervalo.valor === valor) ?? INTERVALO_PADRAO
}

// O ticker da URL como o backend o guarda: sem espaços, em maiúsculas. Nomes
// como "bitcoin" o backend normaliza (BTC), e a tela troca a URL pelo ticker
export function tickerDaRota(parametro: string | undefined): string | null {
  const ticker = parametro?.trim().toUpperCase() ?? ''
  return ticker === '' ? null : ticker
}

export interface ItensDaLista {
  // as posições abertas, do maior valor para o menor (sem cotação no fim)
  readonly abertos: readonly PosicaoDaCarteira[]
  // os ativos já vendidos por inteiro, por ticker
  readonly encerrados: readonly PosicaoEncerrada[]
}

export function itensDaLista(resumo: ResumoDaCarteira): ItensDaLista {
  const encerrados = [...(resumo.encerrados ?? [])].sort((a, b) => (a.ticker ?? '').localeCompare(b.ticker ?? ''))
  return { abertos: ordenarPorValor(resumo.ativos ?? []), encerrados }
}

// O ativo aberto em /ativos, sem ticker: a maior posição, ou o primeiro
// encerrado se não há posição aberta. Nulo com a carteira vazia
export function tickerPadrao(itens: ItensDaLista): string | null {
  return itens.abertos[0]?.ticker ?? itens.encerrados[0]?.ticker ?? null
}

function buscaDoIntervalo(intervalo: IntervaloDasVelas): string {
  return intervalo.valor === INTERVALO_PADRAO.valor ? '' : `?${PARAMETRO_DO_INTERVALO}=${intervalo.valor}`
}

// Caminho do detalhe de um ativo, mantendo o intervalo escolhido
export function caminhoDoAtivo(ticker: string, intervalo: IntervaloDasVelas): string {
  return `/ativos/${encodeURIComponent(ticker)}${buscaDoIntervalo(intervalo)}`
}

// Caminho da lista (/ativos), mantendo o intervalo escolhido
export function caminhoDaLista(intervalo: IntervaloDasVelas): string {
  return `/ativos${buscaDoIntervalo(intervalo)}`
}

// Nova transação e Simulações chegam com o ativo escolhido (?ativo=BTC); a 2.9a
// e a 2.10 leem o mesmo parâmetro
export const PARAMETRO_DO_ATIVO = 'ativo'

export function comAtivo(caminho: string, ticker: string): string {
  return `${caminho}?${PARAMETRO_DO_ATIVO}=${encodeURIComponent(ticker)}`
}

const ROTULOS_DA_ORIGEM: Readonly<Record<TransacaoDoUsuarioOrigem, string>> = {
  MANUAL: 'Manual',
  IMPORTACAO_CSV: 'Importação CSV',
  API: 'API',
}

export function rotuloDaOrigem(origem: TransacaoDoUsuario['origem']): string {
  return origem === undefined ? '—' : ROTULOS_DA_ORIGEM[origem]
}

export function rotuloDoTipo(tipo: TransacaoDoUsuario['tipo']): string {
  return tipo === 'VENDA' ? 'Venda' : 'Compra'
}

// Eixo e cursor do gráfico: preço do par em dólar, sem o símbolo (que se
// repetiria em cada marca); 4 casas abaixo de 50, como os preços da tela
export function formatarPrecoDoEixo(valor: number): string {
  const decimal = new Decimal(valor)
  return formatarNumero(decimal, decimal.abs().lessThan(50) ? 4 : 2)
}

function emDolar(valor: Decimal | string): string {
  return formatarPreco(valor, 'USD')
}

// O que o gráfico mostra, para o leitor de tela
export function descricaoDoGrafico(
  par: string,
  intervalo: IntervaloDasVelas,
  velas: readonly Vela[],
  precoMedio: string | null,
): string {
  const fechamento = extremos(velas.flatMap((vela) => (vela.fechamento === undefined ? [] : [vela.fechamento])))
  const maxima = extremos(velas.flatMap((vela) => (vela.maxima === undefined ? [] : [vela.maxima])))
  const minima = extremos(velas.flatMap((vela) => (vela.minima === undefined ? [] : [vela.minima])))
  if (!fechamento || !maxima || !minima) return `${intervalo.nome} de ${par}: sem velas.`
  const medio = precoMedio === null ? '' : ` Seu preço médio: ${emDolar(precoMedio)}.`
  return (
    `${intervalo.nome} de ${par}, as últimas ${String(velas.length)}, em dólar: ` +
    `mínima de ${emDolar(minima.minimo)}, máxima de ${emDolar(maxima.maximo)}, ` +
    `último fechamento de ${emDolar(fechamento.ultimo)}.${medio}`
  )
}
