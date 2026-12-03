import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'

import { CAMBIO_PADRAO, controleDaSessao, Provedores, respostaJson, simularApi } from '../testes/renderizar'
import { converterDeDolar } from './conversao'
import { CHAVE_DA_MOEDA } from './moeda'
import { ValorEmMoeda } from './ValorEmMoeda'

describe('converterDeDolar', () => {
  it('em USD, devolve o valor como veio', () => {
    expect(converterDeDolar('68420.123456789012345678', 'USD', undefined)?.toFixed()).toBe('68420.123456789012345678')
  })

  it('em BRL, multiplica pela PTAX de venda, sem perder casas', () => {
    expect(converterDeDolar('100', 'BRL', '5.4012')?.toFixed()).toBe('540.12')
    expect(converterDeDolar('0.000000000000000001', 'BRL', '5.4')?.toFixed()).toBe('0.0000000000000000054')
  })

  it('em BRL, sem taxa válida, não converte', () => {
    expect(converterDeDolar('100', 'BRL', undefined)).toBeNull()
    expect(converterDeDolar('100', 'BRL', '0')).toBeNull()
    expect(converterDeDolar('100', 'BRL', '-5.4')).toBeNull()
  })
})

describe('ValorEmMoeda', () => {
  function renderizar(elemento: ReactNode) {
    render(<Provedores controle={controleDaSessao()}>{elemento}</Provedores>)
  }

  it('mostra o valor em reais pela PTAX', async () => {
    simularApi()
    renderizar(<ValorEmMoeda valorEmDolar="1000" />)
    expect(await screen.findByText('R$ 5.400,00')).toBeInTheDocument()
  })

  it('mostra o valor em dólar quando a moeda é USD', () => {
    simularApi()
    localStorage.setItem(CHAVE_DA_MOEDA, 'USD')
    renderizar(<ValorEmMoeda valorEmDolar="-16.42" tipo="preco" sinal />)
    expect(screen.getByText('\u2212US$ 16,4200')).toBeInTheDocument()
  })

  it('sem a PTAX, mostra um traço explicado, nunca um valor errado', async () => {
    simularApi({ '/api/v1/cambio/usd-brl': () => respostaJson({ status: 503 }, 503) })
    renderizar(<ValorEmMoeda valorEmDolar="1000" />)
    expect(await screen.findByText(/falta a cotação do dólar/)).toBeInTheDocument()
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument()
  })

  it('usa a venda, não a compra', async () => {
    simularApi({ '/api/v1/cambio/usd-brl': () => respostaJson({ ...CAMBIO_PADRAO, compra: '5', venda: '6' }) })
    renderizar(<ValorEmMoeda valorEmDolar="10" />)
    expect(await screen.findByText('R$ 60,00')).toBeInTheDocument()
  })
})
