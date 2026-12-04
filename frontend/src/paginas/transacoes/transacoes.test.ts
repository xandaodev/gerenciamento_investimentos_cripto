import { describe, expect, it } from 'vitest'

import { RESUMO_VAZIO } from '../../testes/renderizar'
import {
  ativosDoFiltro,
  buscaComFiltros,
  buscaComPagina,
  buscaSemFiltros,
  descricaoDaTransacao,
  filtrosDaBusca,
  inicioDoDia,
  mensagemDaMudanca,
  paginaDaBusca,
  parametrosDaConsulta,
  problemaDoPeriodo,
  SEM_FILTROS,
  temFiltros,
  textoDoTotal,
} from './transacoes'

// Os testes rodam no fuso de São Paulo (vite.config.ts)
function busca(texto: string): URLSearchParams {
  return new URLSearchParams(texto)
}

describe('filtros na URL', () => {
  it('lê ativo, tipo e período', () => {
    expect(filtrosDaBusca(busca('ativo=btc&tipo=VENDA&de=2026-01-01&ate=2026-06-30'))).toEqual({
      ativo: 'BTC',
      tipo: 'VENDA',
      de: '2026-01-01',
      ate: '2026-06-30',
    })
  })

  it('ignora o que não serve', () => {
    expect(filtrosDaBusca(busca('ativo=BT-C&tipo=TROCA&de=2026-02-30&ate=ontem'))).toEqual(SEM_FILTROS)
    expect(filtrosDaBusca(busca('ativo=&de=0202-01-01'))).toEqual(SEM_FILTROS)
  })

  it('conta a página a partir de 1 na URL e de 0 na API', () => {
    expect(paginaDaBusca(busca(''))).toBe(0)
    expect(paginaDaBusca(busca('pagina=1'))).toBe(0)
    expect(paginaDaBusca(busca('pagina=3'))).toBe(2)
    expect(paginaDaBusca(busca('pagina=0'))).toBe(0)
    expect(paginaDaBusca(busca('pagina=-2'))).toBe(0)
    expect(paginaDaBusca(busca('pagina=dois'))).toBe(0)
  })

  it('mudar um filtro volta à primeira página e mantém os outros', () => {
    const nova = buscaComFiltros(busca('ativo=BTC&pagina=3'), { tipo: 'COMPRA' })
    expect(nova.toString()).toBe('ativo=BTC&tipo=COMPRA')
    expect(buscaComFiltros(nova, { ativo: null }).toString()).toBe('tipo=COMPRA')
    expect(buscaSemFiltros(busca('ativo=BTC&tipo=VENDA&de=2026-01-01&ate=2026-02-01&pagina=2')).toString()).toBe('')
  })

  it('a primeira página não aparece na URL', () => {
    expect(buscaComPagina(busca('ativo=BTC'), 1).toString()).toBe('ativo=BTC&pagina=2')
    expect(buscaComPagina(busca('ativo=BTC&pagina=2'), 0).toString()).toBe('ativo=BTC')
  })

  it('sabe se há filtro', () => {
    expect(temFiltros(SEM_FILTROS)).toBe(false)
    expect(temFiltros({ ...SEM_FILTROS, ate: '2026-01-01' })).toBe(true)
  })
})

describe('período', () => {
  it('o dia começa à meia-noite no fuso do navegador', () => {
    expect(inicioDoDia('2026-03-15')?.toISOString()).toBe('2026-03-15T03:00:00.000Z')
    expect(inicioDoDia('2026-02-30')).toBeNull()
    expect(inicioDoDia('0002-01-01')).toBeNull()
  })

  it('manda os dois dias inteiros, com o fuso de cada data', () => {
    expect(parametrosDaConsulta({ ...SEM_FILTROS, de: '2026-01-01', ate: '2026-06-30' }, 0)).toEqual({
      de: '2026-01-01T00:00:00-03:00',
      ate: '2026-07-01T00:00:00-03:00',
      pagina: 0,
      tamanho: 20,
    })
    // no antigo horário de verão, o deslocamento era -02:00
    expect(parametrosDaConsulta({ ...SEM_FILTROS, de: '2018-01-10', ate: '2018-01-10' }, 0)).toMatchObject({
      de: '2018-01-10T00:00:00-02:00',
      ate: '2018-01-11T00:00:00-02:00',
    })
  })

  it('num dia em que o horário de verão começava à meia-noite, o dia começa à 01:00', () => {
    expect(parametrosDaConsulta({ ...SEM_FILTROS, de: '2018-11-04', ate: '2018-11-03' }, 0)).toBeNull()
    expect(parametrosDaConsulta({ ...SEM_FILTROS, de: '2018-11-04' }, 0)).toMatchObject({
      de: '2018-11-04T01:00:00-02:00',
    })
    expect(parametrosDaConsulta({ ...SEM_FILTROS, ate: '2018-11-03' }, 0)).toMatchObject({
      ate: '2018-11-04T01:00:00-02:00',
    })
  })

  it('recusa o período ao contrário e aceita um dia só', () => {
    expect(problemaDoPeriodo({ ...SEM_FILTROS, de: '2026-02-01', ate: '2026-01-31' })).toBe(
      'O início do período é depois do fim.',
    )
    expect(parametrosDaConsulta({ ...SEM_FILTROS, de: '2026-02-01', ate: '2026-01-31' }, 0)).toBeNull()
    expect(problemaDoPeriodo({ ...SEM_FILTROS, de: '2026-02-01', ate: '2026-02-01' })).toBeNull()
  })

  it('manda o ativo, o tipo e a página', () => {
    expect(parametrosDaConsulta({ ...SEM_FILTROS, ativo: 'ETH', tipo: 'COMPRA' }, 4)).toEqual({
      ticker: 'ETH',
      tipo: 'COMPRA',
      pagina: 4,
      tamanho: 20,
    })
  })
})

describe('textos e opções', () => {
  it('os ativos do filtro são os da carteira, mais o da URL', () => {
    const resumo = { ...RESUMO_VAZIO, ativos: [{ ticker: 'SOL' }, { ticker: 'BTC' }], encerrados: [{ ticker: 'ADA' }] }
    expect(ativosDoFiltro(resumo, null)).toEqual(['ADA', 'BTC', 'SOL'])
    expect(ativosDoFiltro(resumo, 'ETH')).toEqual(['ADA', 'BTC', 'ETH', 'SOL'])
    expect(ativosDoFiltro(undefined, 'BTC')).toEqual(['BTC'])
  })

  it('descreve a transação com a quantidade exata e a hora local', () => {
    expect(
      descricaoDaTransacao({
        tipo: 'VENDA',
        ticker: 'BTC',
        quantidade: '0.014615609470914937',
        data: '2026-11-20T13:00:00Z',
      }),
    ).toBe('Venda de 0,014615609470914937 BTC em 20/11/2026 10:00')
  })

  it('conta as transações', () => {
    expect(textoDoTotal(1)).toBe('1 transação')
    expect(textoDoTotal(1234)).toBe('1.234 transações')
  })

  it('confirma a alteração e a exclusão', () => {
    expect(mensagemDaMudanca({ tipo: 'COMPRA', ticker: 'ETH' }, 'alterada')).toBe('Compra de ETH alterada.')
    expect(mensagemDaMudanca({ tipo: 'VENDA', ticker: 'BTC' }, 'excluida')).toBe('Venda de BTC excluída.')
  })
})
