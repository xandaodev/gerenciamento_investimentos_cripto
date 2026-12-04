// Casos compartilhados das simulações (decisão F do PLANO_ETAPAS): os arquivos
// de contratos/simulacoes/*.json rodam aqui, contra as contas do frontend, e no
// JUnit (CasosSimulacaoCompartilhadosTest), contra o CarteiraService. Uma conta
// mudou no backend? O caso dela quebra lá; com o JSON corrigido, ele quebra
// aqui até a conta do frontend mudar também.
//
// Entradas e saídas são texto. A saída esperada vem em notação simples, sem
// zeros à direita (como o /api/v1 manda), e o valor calculado é comparado
// nessa forma, inteiro. O caso traz todas as saídas da conta, e null é "não há"
// (sem posição, sem cotação), nunca zero. Um caso com "erro" é o que o backend
// recusa com uma exceção; aqui, a conta devolve nulo.
import { describe, expect, it } from 'vitest'
import * as z from 'zod'

import { Decimal } from '../formatacao/decimal'
import { aplicarCompra, aplicarVenda, posicaoDe, precoMedio, type Posicao } from './posicao'
import { simularNovaCompra, simularPrecoAlvo } from './simulacoes'

const Valores = z.record(z.string(), z.string().nullable())
const Caso = z.union([
  z.strictObject({ nome: z.string(), entrada: Valores, saida: Valores }),
  z.strictObject({ nome: z.string(), entrada: Valores, erro: z.enum(['saldo-insuficiente', 'sem-saldo', 'valor-invalido']) }),
])
const ArquivoDeCasos = z.strictObject({
  operacao: z.string(),
  descricao: z.string(),
  casos: z.array(Caso).min(1),
})

type Entrada = z.infer<typeof Valores>
type Saida = Record<string, Decimal | null>

// Os arquivos ficam na raiz do monorepo, fora do frontend/. O glob do Vite os
// lê nos testes sem entrar no typecheck nem no build, que na imagem Docker não
// têm a pasta contratos/
const arquivos = import.meta.glob('../../../contratos/simulacoes/*.json', { eager: true, import: 'default' })

function texto(entrada: Entrada, campo: string): string {
  const valor = entrada[campo]
  if (valor === undefined || valor === null) throw new Error(`A entrada não tem o campo ${campo}.`)
  return valor
}

function textoOuNulo(entrada: Entrada, campo: string): string | null {
  const valor = entrada[campo]
  if (valor === undefined) throw new Error(`A entrada não tem o campo ${campo}.`)
  return valor
}

// a posição de partida, como o replay a deixaria: saldo e custo exato
function posicao(entrada: Entrada): Posicao {
  return posicaoDe(texto(entrada, 'saldo'), texto(entrada, 'custoTotal'))
}

function operacao(entrada: Entrada) {
  return {
    quantidade: texto(entrada, 'quantidade'),
    precoUnitario: texto(entrada, 'precoUnitario'),
    taxa: texto(entrada, 'taxa'),
  }
}

// A conta de cada arquivo: as saídas, ou nulo onde o backend lançaria um erro
const contas: Record<string, (entrada: Entrada) => Saida | null> = {
  compra: (entrada) => {
    const depois = aplicarCompra(posicao(entrada), operacao(entrada))
    return { saldo: depois.saldo, custoTotal: depois.custoTotal, precoMedio: precoMedio(depois) }
  },
  venda: (entrada) => {
    const venda = aplicarVenda(posicao(entrada), operacao(entrada))
    if (venda === null) return null
    return {
      saldo: venda.posicao.saldo,
      custoTotal: venda.posicao.custoTotal,
      precoMedio: precoMedio(venda.posicao),
      lucroRealizado: venda.lucroRealizado,
    }
  },
  'nova-compra': (entrada) => {
    const simulacao = simularNovaCompra(posicao(entrada), texto(entrada, 'aporte'), texto(entrada, 'preco'))
    if (simulacao === null) return null
    return {
      qtdComprada: simulacao.qtdComprada,
      saldoAtual: simulacao.saldoAtual,
      novoSaldoTotal: simulacao.novoSaldoTotal,
      pmAtual: simulacao.pmAtual,
      novoPM: simulacao.novoPM,
      diferencaPM: simulacao.diferencaPM,
      valorizacaoNecessaria: simulacao.valorizacaoNecessaria,
    }
  },
  'preco-alvo': (entrada) => {
    const simulacao = simularPrecoAlvo(
      posicao(entrada),
      texto(entrada, 'precoAlvo'),
      textoOuNulo(entrada, 'precoAtual'),
    )
    if (simulacao === null) return null
    return { ...simulacao }
  },
}

// a forma do /api/v1: notação simples, sem zeros à direita
function paraTexto(valor: Decimal): string {
  return valor.isZero() ? '0' : valor.toFixed()
}

const documentos = Object.entries(arquivos).map(([caminho, conteudo]) => ({
  arquivo: caminho.split('/').at(-1) ?? caminho,
  ...ArquivoDeCasos.parse(conteudo),
}))

describe('casos compartilhados das simulações', () => {
  it('lê os arquivos da raiz, e cada um tem a sua conta', () => {
    // um arquivo novo sem conta seria ignorado em silêncio, e um caminho errado
    // no glob, nenhum arquivo
    expect(documentos.map(({ arquivo }) => arquivo).sort()).toEqual(
      Object.keys(contas).map((nome) => `${nome}.json`).sort(),
    )
    for (const { arquivo, operacao: nome } of documentos) expect(`${nome}.json`).toBe(arquivo)
  })

  for (const { arquivo, operacao: nome, casos } of documentos) {
    describe(arquivo, () => {
      for (const caso of casos) {
        it(caso.nome, () => {
          const conta = contas[nome]
          if (conta === undefined) throw new Error(`Sem conta para ${arquivo}.`)
          const calculado = conta(caso.entrada)

          if ('erro' in caso) {
            expect(calculado, 'o backend recusa este caso').toBeNull()
            return
          }
          if (calculado === null) throw new Error('A conta recusou um caso que o backend aceita.')

          expect(Object.keys(calculado).sort(), 'o caso traz todas as saídas da conta, e só elas').toEqual(
            Object.keys(caso.saida).sort(),
          )
          for (const [campo, esperado] of Object.entries(caso.saida)) {
            const valor = calculado[campo] ?? null
            if (esperado === null) {
              expect(valor, campo).toBeNull()
              continue
            }
            expect(paraTexto(new Decimal(esperado)), `${campo} em notação simples, sem zeros à direita`).toBe(esperado)
            expect(valor === null ? null : paraTexto(valor), campo).toBe(esperado)
          }
        })
      }
    })
  }
})
