// Regras da tela de Transações (etapa 2.9b, BUSINESS_RULES §22.7) sem React:
// os filtros e a página na URL, o período em instantes com o fuso do navegador
// e os textos. Nenhum cálculo financeiro: os valores vêm prontos da API.
import type { ListarTransacoesParams, ResumoDaCarteira, TransacaoDoUsuario } from '../../api/gerado/modelos'
import { formatarQuantidade } from '../../formatacao/formatacao'
import { formatarDataEHora } from '../../formatacao/tempo'
import { PARAMETRO_DO_ATIVO, rotuloDoTipo } from '../ativos/ativos'
import { comFuso, normalizarTicker, tickerValido } from '../nova-transacao/nova-transacao'

// itens por página (o padrão do backend)
export const TAMANHO_DA_PAGINA = 20

export type TipoDoFiltro = 'COMPRA' | 'VENDA'

// Os filtros como ficam na URL: /transacoes?ativo=BTC&tipo=VENDA&de=2026-01-01&ate=2026-06-30&pagina=2.
// A URL guarda a escolha ao recarregar, ao voltar da edição e no "Ver em
// Transações" do ativo, que usa o mesmo ?ativo= da Nova transação
export interface FiltrosDasTransacoes {
  readonly ativo: string | null
  readonly tipo: TipoDoFiltro | null
  // dias no formato do <input type="date"> (AAAA-MM-DD), no fuso do navegador,
  // os dois inclusivos
  readonly de: string | null
  readonly ate: string | null
}

export const SEM_FILTROS: FiltrosDasTransacoes = { ativo: null, tipo: null, de: null, ate: null }

const PARAMETROS = { ativo: PARAMETRO_DO_ATIVO, tipo: 'tipo', de: 'de', ate: 'ate' } as const satisfies Record<
  keyof FiltrosDasTransacoes,
  string
>
export const PARAMETRO_DA_PAGINA = 'pagina'

const DIA = /^(\d{4})-(\d{2})-(\d{2})$/

// O começo do dia, no fuso do navegador. Nulo se não é um dia de verdade
// ("2026-02-30") ou se o ano tem menos de 4 dígitos (o campo de data passa por
// 0002, 0020 e 0202 enquanto a pessoa digita 2026). Num dia em que o horário
// de verão começava à meia-noite, o dia começa à 01:00, como o navegador faz
export function inicioDoDia(dia: string): Date | null {
  const partes = DIA.exec(dia)
  if (!partes) return null
  const [, ano = '', mes = '', diaDoMes = ''] = partes
  if (Number(ano) < 1000) return null
  const data = new Date(Number(ano), Number(mes) - 1, Number(diaDoMes))
  const mesmoDia =
    data.getFullYear() === Number(ano) && data.getMonth() === Number(mes) - 1 && data.getDate() === Number(diaDoMes)
  return mesmoDia ? data : null
}

// O começo do dia seguinte: o fim (exclusivo) de um período que inclui o dia
function inicioDoDiaSeguinte(dia: string): Date | null {
  const inicio = inicioDoDia(dia)
  if (inicio === null) return null
  return new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 1)
}

function diaDaBusca(valor: string | null): string | null {
  return valor !== null && inicioDoDia(valor) !== null ? valor : null
}

// Os filtros da URL. Um valor que não serve (tipo desconhecido, dia
// inexistente, ticker com símbolos) é ignorado, como se não estivesse lá
export function filtrosDaBusca(busca: URLSearchParams): FiltrosDasTransacoes {
  const ativo = busca.get(PARAMETROS.ativo)
  const tipo = busca.get(PARAMETROS.tipo)
  return {
    ativo: ativo !== null && tickerValido(ativo) ? normalizarTicker(ativo) : null,
    tipo: tipo === 'COMPRA' || tipo === 'VENDA' ? tipo : null,
    de: diaDaBusca(busca.get(PARAMETROS.de)),
    ate: diaDaBusca(busca.get(PARAMETROS.ate)),
  }
}

// A página da URL, contada a partir de 1 (?pagina=2), como o índice da API,
// que começa em 0. Sem o parâmetro, ou com um valor que não serve, a primeira
export function paginaDaBusca(busca: URLSearchParams): number {
  const valor = busca.get(PARAMETRO_DA_PAGINA)
  if (valor === null || !/^\d{1,6}$/.test(valor)) return 0
  return Math.max(Number(valor) - 1, 0)
}

// A URL com os filtros mudados, mantendo os outros parâmetros. Mudar um filtro
// volta à primeira página
export function buscaComFiltros(atual: URLSearchParams, mudanca: Partial<FiltrosDasTransacoes>): URLSearchParams {
  const nova = new URLSearchParams(atual)
  for (const [chave, valor] of Object.entries(mudanca) as [keyof FiltrosDasTransacoes, string | null][]) {
    if (valor === null || valor === '') nova.delete(PARAMETROS[chave])
    else nova.set(PARAMETROS[chave], valor)
  }
  nova.delete(PARAMETRO_DA_PAGINA)
  return nova
}

export function buscaSemFiltros(atual: URLSearchParams): URLSearchParams {
  return buscaComFiltros(atual, SEM_FILTROS)
}

export function buscaComPagina(atual: URLSearchParams, pagina: number): URLSearchParams {
  const nova = new URLSearchParams(atual)
  if (pagina <= 0) nova.delete(PARAMETRO_DA_PAGINA)
  else nova.set(PARAMETRO_DA_PAGINA, String(pagina + 1))
  return nova
}

export function temFiltros(filtros: FiltrosDasTransacoes): boolean {
  return filtros.ativo !== null || filtros.tipo !== null || filtros.de !== null || filtros.ate !== null
}

// O período ao contrário não é enviado: a lista ficaria vazia sem explicação
export function problemaDoPeriodo(filtros: FiltrosDasTransacoes): string | null {
  if (filtros.de === null || filtros.ate === null) return null
  return filtros.de > filtros.ate ? 'O início do período é depois do fim.' : null
}

// Os parâmetros do GET /api/v1/transacoes. O período vai como instantes com o
// deslocamento do fuso naquela data: "de" é o começo do dia escolhido, e
// "até", o começo do dia seguinte (exclusivo na API), então o dia final entra
// inteiro. Nulo com o período ao contrário
export function parametrosDaConsulta(filtros: FiltrosDasTransacoes, pagina: number): ListarTransacoesParams | null {
  if (problemaDoPeriodo(filtros) !== null) return null
  const de = filtros.de === null ? null : inicioDoDia(filtros.de)
  const ate = filtros.ate === null ? null : inicioDoDiaSeguinte(filtros.ate)
  return {
    ...(filtros.ativo === null ? {} : { ticker: filtros.ativo }),
    ...(filtros.tipo === null ? {} : { tipo: filtros.tipo }),
    ...(de === null ? {} : { de: comFuso(de) }),
    ...(ate === null ? {} : { ate: comFuso(ate) }),
    pagina,
    tamanho: TAMANHO_DA_PAGINA,
  }
}

// Os ativos do filtro: os da carteira (abertos e encerrados), por ticker, mais
// o da URL se não estiver entre eles (um ativo sem transação ainda é um filtro
// válido: a lista só fica vazia)
export function ativosDoFiltro(resumo: ResumoDaCarteira | undefined, escolhido: string | null): string[] {
  const tickers = new Set<string>()
  for (const ativo of [...(resumo?.ativos ?? []), ...(resumo?.encerrados ?? [])]) {
    if (ativo.ticker !== undefined) tickers.add(ativo.ticker)
  }
  if (escolhido !== null) tickers.add(escolhido)
  return [...tickers].sort((a, b) => a.localeCompare(b))
}

// "Venda de 0,5 BTC em 20/11/2026 10:00": o nome da transação nos botões e na
// confirmação da exclusão
export function descricaoDaTransacao(transacao: TransacaoDoUsuario): string {
  const quantidade = formatarQuantidade(transacao.quantidade ?? '0', 18)
  const data = transacao.data === undefined ? '' : ` em ${formatarDataEHora(transacao.data)}`
  return `${rotuloDoTipo(transacao.tipo)} de ${quantidade} ${transacao.ticker ?? ''}${data}`
}

// "87 transações", "1 transação"
export function textoDoTotal(total: number): string {
  return total === 1 ? '1 transação' : `${total.toLocaleString('pt-BR')} transações`
}

// A confirmação depois de alterar ou excluir ("Venda de BTC excluída.")
export function mensagemDaMudanca(
  transacao: { readonly tipo?: TransacaoDoUsuario['tipo']; readonly ticker?: string | undefined },
  mudanca: 'alterada' | 'excluida',
): string {
  const acao = mudanca === 'alterada' ? 'alterada' : 'excluída'
  return `${rotuloDoTipo(transacao.tipo)} de ${transacao.ticker ?? ''} ${acao}.`
}
