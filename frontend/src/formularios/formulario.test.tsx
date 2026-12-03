// A base dos formulários funcionando junta: react-hook-form, o schema Zod
// gerado do contrato (com as mensagens em português) e os erros da API
import { zodResolver } from '@hookform/resolvers/zod'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm } from 'react-hook-form'
import { describe, expect, it, vi } from 'vitest'
import type * as zod from 'zod'

import { ErroDaApi } from '../api/cliente-http'
import { CadastrarContaBody } from '../api/gerado/zod/criptovision.zod'
import { CampoDeTexto } from './CampoDeTexto'
import { aplicarErrosDaApi } from './erros-da-api'

type DadosDaConta = zod.infer<typeof CadastrarContaBody>

function FormularioDeExemplo({ enviar }: { enviar: (dados: DadosDaConta) => Promise<void> }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DadosDaConta>({ resolver: zodResolver(CadastrarContaBody) })

  const aoEnviar = handleSubmit(async (dados) => {
    try {
      await enviar(dados)
    } catch (erro) {
      aplicarErrosDaApi(erro, setError, ['login', 'senha'])
    }
  })

  return (
    <form
      noValidate
      onSubmit={(evento) => {
        void aoEnviar(evento)
      }}
    >
      <CampoDeTexto rotulo="Login" autoComplete="username" erro={errors.login?.message} {...register('login')} />
      <CampoDeTexto
        rotulo="Senha"
        type="password"
        dica="De 8 a 64 caracteres."
        erro={errors.senha?.message}
        {...register('senha')}
      />
      {errors.root?.servidor ? <p role="alert">{errors.root.servidor.message}</p> : null}
      <button type="submit">Criar conta</button>
    </form>
  )
}

async function preencher(login: string, senha: string) {
  const usuario = userEvent.setup()
  if (login) await usuario.type(screen.getByLabelText('Login'), login)
  if (senha) await usuario.type(screen.getByLabelText('Senha'), senha)
  await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
}

describe('formulários', () => {
  it('valida com o schema gerado e mostra as mensagens em português', async () => {
    const enviar = vi.fn(() => Promise.resolve())
    render(<FormularioDeExemplo enviar={enviar} />)

    await preencher('ab', '123')

    const login = screen.getByLabelText('Login')
    expect(login).toHaveAttribute('aria-invalid', 'true')
    expect(login).toHaveAccessibleDescription('Use pelo menos 3 caracteres.')
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('De 8 a 64 caracteres. Use pelo menos 8 caracteres.')
    expect(enviar).not.toHaveBeenCalled()
  })

  it('envia os dados válidos', async () => {
    const enviar = vi.fn(() => Promise.resolve())
    render(<FormularioDeExemplo enviar={enviar} />)

    await preencher('ana.souza', 'senha-forte-1')

    expect(enviar).toHaveBeenCalledWith({ login: 'ana.souza', senha: 'senha-forte-1' })
    expect(screen.getByLabelText('Login')).not.toHaveAttribute('aria-invalid')
  })

  it('põe o erro de campo da API ao lado do campo', async () => {
    const enviar = vi.fn(() =>
      Promise.reject(
        new ErroDaApi(400, { detail: 'Dados inválidos.', erros: [{ campo: 'login', mensagem: 'Login indisponível.' }] }, null),
      ),
    )
    render(<FormularioDeExemplo enviar={enviar} />)

    await preencher('ana.souza', 'senha-forte-1')

    expect(screen.getByLabelText('Login')).toHaveAccessibleDescription('Login indisponível.')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('um erro que não é de campo vai para o erro geral', async () => {
    const enviar = vi.fn(() =>
      Promise.reject(new ErroDaApi(429, { detail: 'Muitas tentativas. Tente em 60 segundos.' }, 'r1')),
    )
    render(<FormularioDeExemplo enviar={enviar} />)

    await preencher('ana.souza', 'senha-forte-1')

    expect(await screen.findByRole('alert')).toHaveTextContent('Muitas tentativas. Tente em 60 segundos.')
  })

  it('um campo da API que o formulário não tem também vai para o erro geral', async () => {
    const enviar = vi.fn(() =>
      Promise.reject(new ErroDaApi(400, { detail: 'Dados inválidos.', erros: [{ campo: 'outro', mensagem: 'x' }] }, null)),
    )
    render(<FormularioDeExemplo enviar={enviar} />)

    await preencher('ana.souza', 'senha-forte-1')

    expect(await screen.findByRole('alert')).toHaveTextContent('Dados inválidos.')
  })
})
