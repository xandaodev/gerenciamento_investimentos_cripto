// Regras da tela de Simulações (etapa 2.10, BUSINESS_RULES §22.8) sem React:
// os modos, o ativo e o modo na URL, os campos e a régua. As contas ficam em
// calculos/simulacoes.ts e calculos/posicao.ts, conferidas com as do backend
// pelos casos compartilhados.
import type { PosicaoDaCarteira, ResumoDaCarteira } from '../../api/gerado/modelos'
import { posicaoDe, type Posicao } from '../../calculos/posicao'
import { precoDoAtalho } from '../../calculos/simulacoes'
import { MOEDA_SEM_VELAS, ordenarPorValor } from '../../carteira/carteira'
import { Decimal } from '../../formatacao/decimal'
import { paraOCampo, problemaDoValor } from '../../formularios/numero-digitado'
import { PARAMETRO_DO_ATIVO } from '../ativos/ativos'

// ---------------------------------------------------------------------------
// Modos

export type ModoDaSimulacao = 'preco-alvo' | 'nova-compra' | 'venda-parcial'

export const MODOS: readonly { readonly valor: ModoDaSimulacao; readonly titulo: string; readonly descricao: string }[] = [
  { valor: 'preco-alvo', titulo: 'Preço-alvo', descricao: 'Lucro ou perda se o ativo chegar a um preço' },
  { valor: 'nova-compra', titulo: 'Nova compra', descricao: 'Como uma compra muda o seu preço médio' },
  { valor: 'venda-parcial', titulo: 'Venda parcial', descricao: 'Quanto você realiza vendendo uma parte' },
]

export const MODO_PADRAO: ModoDaSimulacao = 'preco-alvo'
export const PARAMETRO_DO_MODO = 'modo'

// O modo da URL (?modo=nova-compra); um valor desconhecido vale o padrão
export function modoDaBusca(valor: string | null): ModoDaSimulacao {
  return MODOS.find((modo) => modo.valor === valor)?.valor ?? MODO_PADRAO
}

// A busca com o ativo e o modo escolhidos; o modo padrão sai da URL
export function buscaDaSimulacao(atual: URLSearchParams, mudanca: { ticker?: string; modo?: ModoDaSimulacao }): URLSearchParams {
  const nova = new URLSearchParams(atual)
  if (mudanca.ticker !== undefined) nova.set(PARAMETRO_DO_ATIVO, mudanca.ticker)
  if (mudanca.modo !== undefined) {
    if (mudanca.modo === MODO_PADRAO) nova.delete(PARAMETRO_DO_MODO)
    else nova.set(PARAMETRO_DO_MODO, mudanca.modo)
  }
  return nova
}

// ---------------------------------------------------------------------------
// Ativos

// Os ativos que dá para simular: as posições abertas, na ordem da Visão geral
// (do maior valor para o menor, os sem cotação no fim). O USDT fica de fora:
// vale sempre 1
export function ativosSimulaveis(resumo: ResumoDaCarteira): PosicaoDaCarteira[] {
  return ordenarPorValor(resumo.ativos ?? []).filter(
    (ativo) => ativo.ticker !== undefined && ativo.ticker !== MOEDA_SEM_VELAS && new Decimal(ativo.saldo ?? '0').greaterThan(0),
  )
}

export interface AtivoEscolhido {
  readonly ativo: PosicaoDaCarteira
  // o ticker da URL que não é uma posição aberta (vendido, nunca comprado ou o
  // USDT): a tela avisa e abre a maior posição
  readonly pedidoSemPosicao: string | null
}

// O ativo da URL (?ativo=BTC, em maiúsculas) ou, sem ele, a maior posição.
// Nulo sem nenhum ativo para simular
export function ativoEscolhido(ativos: readonly PosicaoDaCarteira[], daBusca: string | null): AtivoEscolhido | null {
  const [primeiro] = ativos
  if (primeiro === undefined) return null
  const pedido = daBusca?.trim().toUpperCase() ?? ''
  if (pedido === '') return { ativo: primeiro, pedidoSemPosicao: null }
  const ativo = ativos.find((candidato) => candidato.ticker === pedido)
  return ativo === undefined ? { ativo: primeiro, pedidoSemPosicao: pedido } : { ativo, pedidoSemPosicao: null }
}

// ---------------------------------------------------------------------------
// Campos

// Os atalhos do preço-alvo, em percentual sobre a cotação (DESIGN.md)
export const ATALHOS = [-20, -10, 10, 25, 50, 100] as const
// o alvo com que a tela abre: a cotação + 25%
export const ATALHO_INICIAL = 25
// a nova compra abre com US$ 500, como no desenho
export const APORTE_INICIAL = '500'
// a venda parcial vai de 5% a 100% da posição, de 5 em 5, e abre em 25%
export const FATIA_MINIMA = 5
export const FATIA_MAXIMA = 100
export const PASSO_DA_FATIA = 5
export const FATIA_INICIAL = 25

export interface CamposDaSimulacao {
  // preço-alvo, em US$, como digitado
  readonly alvo: string
  // quanto compraria, em US$
  readonly aporte: string
  // a que preço compraria, em US$ (abre com a cotação)
  readonly precoDaCompra: string
  // fatia da posição a vender, em percentual
  readonly fatia: number
}

// Os campos com que um ativo abre: o alvo na cotação + 25% e o preço da compra
// na cotação (cotacaoDoAtivo). Sem cotação, os dois ficam vazios para a pessoa
// digitar
export function camposIniciais(cotacao: Decimal | null): CamposDaSimulacao {
  return {
    alvo: cotacao === null ? '' : paraOCampo(precoDoAtalho(cotacao, ATALHO_INICIAL)),
    aporte: APORTE_INICIAL,
    precoDaCompra: cotacao === null ? '' : paraOCampo(cotacao),
    fatia: FATIA_INICIAL,
  }
}

// O rótulo de um atalho: "−20%", "+25%" (com o menos tipográfico)
export function rotuloDoAtalho(percentual: number): string {
  return `${percentual < 0 ? '−' : '+'}${String(Math.abs(percentual))}%`
}

// ---------------------------------------------------------------------------
// Régua

export interface MarcaDaRegua {
  readonly rotulo: string
  readonly valor: Decimal
  // a cor do ponto: apagado (o preço médio, as pontas), normal (hoje) ou em
  // destaque (o que a pessoa simula: o alvo, a compra, a venda)
  readonly tom?: 'apagado' | 'destaque'
}

export interface MarcaPosicionada extends MarcaDaRegua {
  // de 4 a 96 (% da largura), só para desenhar
  readonly posicao: number
  // rótulo acima da linha, quando a marca anterior está perto demais
  readonly rotuloAcima: boolean
}

// a distância mínima, em % da largura, para dois rótulos lado a lado
const DISTANCIA_DOS_ROTULOS = 14

// As marcas da régua (preço médio, hoje, alvo…) nas posições proporcionais aos
// valores, com folga nas pontas, como no desenho. O number só serve para
// desenhar: os valores exatos ficam no texto da tela
export function marcasNaRegua(marcas: readonly MarcaDaRegua[], folga = { abaixo: 0.1, acima: 0.05 }): MarcaPosicionada[] {
  if (marcas.length === 0) return []
  const numeros = marcas.map((marca) => marca.valor.toNumber())
  const minimo = Math.min(...numeros) * (1 - folga.abaixo)
  const maximo = Math.max(...numeros) * (1 + folga.acima)
  const largura = maximo - minimo
  const posicionadas = marcas.map((marca, indice) => ({
    ...marca,
    posicao: largura > 0 ? 4 + (((numeros[indice] ?? 0) - minimo) / largura) * 92 : 50,
  }))
  // da esquerda para a direita: o rótulo fica embaixo da linha se o último de
  // baixo está longe; senão, em cima, se o último de cima está longe; sem
  // espaço nos dois, embaixo
  const ordem = [...posicionadas].sort((a, b) => a.posicao - b.posicao)
  const acima = new Set<MarcaDaRegua>()
  let ultimoEmbaixo = -Infinity
  let ultimoAcima = -Infinity
  for (const marca of ordem) {
    if (marca.posicao - ultimoEmbaixo >= DISTANCIA_DOS_ROTULOS) {
      ultimoEmbaixo = marca.posicao
    } else if (marca.posicao - ultimoAcima >= DISTANCIA_DOS_ROTULOS) {
      acima.add(marca)
      ultimoAcima = marca.posicao
    } else {
      ultimoEmbaixo = marca.posicao
    }
  }
  return posicionadas.map((marca) => ({ ...marca, rotuloAcima: acima.has(marca) }))
}

// A régua da venda parcial: de 0% a 100% da posição, com a fatia vendida
export function marcasDaFatia(fatia: number): MarcaPosicionada[] {
  const naRegua = (percentual: number) => 4 + (percentual / 100) * 92
  // nas pontas, o rótulo da venda sobe para não cobrir o 0% ou o 100%
  const vendaNaPonta = fatia < DISTANCIA_DOS_ROTULOS || fatia > 100 - DISTANCIA_DOS_ROTULOS
  return [
    { rotulo: '0%', valor: new Decimal(0), posicao: naRegua(0), rotuloAcima: false, tom: 'apagado' },
    {
      rotulo: `Venda de ${String(fatia)}%`,
      valor: new Decimal(fatia),
      posicao: naRegua(fatia),
      rotuloAcima: vendaNaPonta,
      tom: 'destaque',
    },
    { rotulo: '100%', valor: new Decimal(100), posicao: naRegua(100), rotuloAcima: false, tom: 'apagado' },
  ]
}

// ---------------------------------------------------------------------------
// Posição

// A posição exata do resumo (saldo e custoTotal), de onde as contas partem,
// e não o preço médio arredondado (decisão F)
export function posicaoDoAtivo(ativo: PosicaoDaCarteira): Posicao {
  return posicaoDe(ativo.saldo ?? '0', ativo.custoTotal ?? '0')
}

// A cotação de hoje do ativo; nula sem cotação (nunca zero)
export function cotacaoDoAtivo(ativo: PosicaoDaCarteira): Decimal | null {
  if (ativo.precoAtual === null || ativo.precoAtual === undefined) return null
  const cotacao = new Decimal(ativo.precoAtual)
  return cotacao.greaterThan(0) ? cotacao : null
}

// As partes de um texto que existem, separadas; indefinido se nenhuma existe
export function juntar(partes: readonly (string | null)[], separador = ' · '): string | undefined {
  const presentes = partes.filter((parte): parte is string => parte !== null && parte !== '')
  return presentes.length === 0 ? undefined : presentes.join(separador)
}

// O erro a mostrar embaixo de um campo de valor. Vazio não é erro aqui: o
// campo pode abrir vazio (sem cotação) e o card do resultado já diz o que falta
export function erroDoCampo(texto: string): string | undefined {
  return texto.trim() === '' ? undefined : (problemaDoValor(texto) ?? undefined)
}
