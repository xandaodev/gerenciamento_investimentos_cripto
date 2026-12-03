import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import type * as zod from 'zod'

import { ErroDaApi } from '../../api/cliente-http'
import { mensagemDoErro, segundosParaTentarDeNovo } from '../../api/erros'
import { cadastrarConta } from '../../api/gerado/criptovision'
import { CadastrarContaBody } from '../../api/gerado/zod/criptovision.zod'
import botoes from '../../componentes/botoes.module.css'
import { classes } from '../../componentes/classes'
import { CampoDeSenha } from '../../formularios/CampoDeSenha'
import { CampoDeTexto } from '../../formularios/CampoDeTexto'
import { aplicarErrosDaApi } from '../../formularios/erros-da-api'
import { useContagemRegressiva } from '../../formularios/useContagemRegressiva'
import { useSessao } from '../../sessao/sessao'
import { estadoDeVolta, normalizarLogin, rotuloDoEnvio, semEspacosNasPontas } from './acesso'
import estilos from './Acesso.module.css'
import { MolduraDeAcesso } from './MolduraDeAcesso'

type DadosDaConta = zod.infer<typeof CadastrarContaBody>

export const MENSAGEM_DO_FORMATO_DO_LOGIN = 'Use só letras sem acento, números, ponto, hífen e underline.'

// O schema gerado do contrato traz os limites; a mensagem do padrão do login,
// que o Zod escreveria como uma expressão regular, ganha uma frase de gente.
// O login é o único campo com padrão neste formulário
const resolver = zodResolver(CadastrarContaBody, {
  error: (problema) =>
    problema.code === 'invalid_format' && problema.format === 'regex' ? MENSAGEM_DO_FORMATO_DO_LOGIN : undefined,
})

// A API não abre a sessão no cadastro: depois da conta criada, a tela entra com
// o mesmo login e a mesma senha
export function PaginaDeCadastro() {
  const { entrar } = useSessao()
  const local = useLocation()
  const navegar = useNavigate()
  const espera = useContagemRegressiva()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DadosDaConta>({ resolver, defaultValues: { login: '', senha: '' } })

  const aoEnviar = handleSubmit(async (dados) => {
    const credenciais = { login: normalizarLogin(dados.login), senha: dados.senha }
    try {
      await cadastrarConta(credenciais)
    } catch (erro) {
      if (erro instanceof ErroDaApi && erro.status === 409) {
        setError('login', { type: 'servidor', message: mensagemDoErro(erro) })
      } else {
        aplicarErrosDaApi(erro, setError, ['login', 'senha'])
        espera.iniciar(segundosParaTentarDeNovo(erro))
      }
      return
    }

    try {
      // deu certo: a sessão fica autenticada e a moldura leva para o app
      await entrar(credenciais)
    } catch {
      // a conta existe; a tela de entrar explica e já traz o login
      await navegar('/entrar', {
        replace: true,
        state: { ...estadoDeVolta(local.state), contaCriada: credenciais.login },
      })
    }
  })

  return (
    <MolduraDeAcesso titulo="Criar conta">
      <form
        method="post"
        noValidate
        className={estilos.formulario}
        onSubmit={(evento) => {
          void aoEnviar(evento)
        }}
      >
        <CampoDeTexto
          rotulo="Login"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          dica="De 3 a 100 caracteres: letras sem acento, números, ponto, hífen e underline."
          erro={errors.login?.message}
          {...register('login', { setValueAs: semEspacosNasPontas })}
        />
        <CampoDeSenha
          rotulo="Senha"
          autoComplete="new-password"
          dica="De 8 a 64 caracteres."
          erro={errors.senha?.message}
          {...register('senha')}
        />
        {errors.root?.servidor ? (
          <p className={estilos.erroGeral} role="alert">
            {errors.root.servidor.message}
          </p>
        ) : null}
        <button
          type="submit"
          className={classes(botoes.primario, estilos.enviar)}
          disabled={isSubmitting || espera.segundos > 0}
        >
          {rotuloDoEnvio(espera.segundos, isSubmitting, { parado: 'Criar conta', enviando: 'Criando a conta…' })}
        </button>
      </form>
      <p className={estilos.rodape}>
        Já tem conta?{' '}
        <Link to="/entrar" state={estadoDeVolta(local.state)}>
          Entrar
        </Link>
      </p>
    </MolduraDeAcesso>
  )
}
