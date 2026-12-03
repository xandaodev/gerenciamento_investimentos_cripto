import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ErroDaApi } from '../api/cliente-http'
import { EstadoDeErro } from './EstadoDeErro'

describe('EstadoDeErro', () => {
  it('anuncia a mensagem da API e o código para o suporte', () => {
    render(<EstadoDeErro erro={new ErroDaApi(503, { detail: 'Cotações indisponíveis.' }, 'abc-123')} />)

    const alerta = screen.getByRole('alert')
    expect(alerta).toHaveTextContent('Não foi possível carregar')
    expect(alerta).toHaveTextContent('Cotações indisponíveis.')
    expect(alerta).toHaveTextContent('Código para o suporte: abc-123')
  })

  it('oferece tentar de novo quando há o que repetir', async () => {
    const aoTentarDeNovo = vi.fn()
    render(<EstadoDeErro erro={new TypeError('Failed to fetch')} aoTentarDeNovo={aoTentarDeNovo} />)

    expect(screen.getByRole('alert')).toHaveTextContent(/Confira a sua conexão/)
    expect(screen.queryByText(/Código para o suporte/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(aoTentarDeNovo).toHaveBeenCalledOnce()
  })
})
