import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router'
import type * as zod from 'zod'

import { segundosParaTentarDeNovo } from '../../api/erros'
import { AbrirSessaoBody } from '../../api/gerado/zod/criptovision.zod'
import botoes from '../../componentes/botoes.module.css'
import { classes } from '../../componentes/classes'
import { CampoDeSenha } from '../../formularios/CampoDeSenha'
import { CampoDeTexto } from '../../formularios/CampoDeTexto'
import { aplicarErrosDaApi } from '../../formularios/erros-da-api'
import { useContagemRegressiva } from '../../formularios/useContagemRegressiva'
import { useSessao } from '../../sessao/sessao'
import { estadoDeVolta, loginDaContaCriada, normalizarLogin, rotuloDoEnvio, semEspacosNasPontas } from './acesso'
import estilos from './Acesso.module.css'
import { MolduraDeAcesso } from './MolduraDeAcesso'

type DadosDeEntrada = zod.infer<typeof AbrirSessaoBody>

export function PaginaDeEntrar() {
  const { sessao, entrar } = useSessao()
  const local = useLocation()
  const contaCriada = loginDaContaCriada(local.state)
  const espera = useContagemRegressiva()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DadosDeEntrada>({
    resolver: zodResolver(AbrirSessaoBody),
    defaultValues: { login: contaCriada ?? '', senha: '' },
  })

  const aoEnviar = handleSubmit(async ({ login, senha }) => {
    try {
      // deu certo: a sessão fica autenticada e a moldura leva para o app
      await entrar({ login: normalizarLogin(login), senha })
    } catch (erro) {
      aplicarErrosDaApi(erro, setError, ['login', 'senha'])
      espera.iniciar(segundosParaTentarDeNovo(erro))
    }
  })

  const expirou = sessao.situacao === 'anonima' && sessao.motivo === 'expirou'

  return (
    <MolduraDeAcesso titulo="Entrar">
      {expirou ? (
        <p className={estilos.aviso} role="status">
          Sua sessão expirou. Entre de novo para continuar.
        </p>
      ) : null}
      {contaCriada ? (
        <p className={estilos.confirmacao} role="status">
          Conta criada. Entre com o seu login e a sua senha.
        </p>
      ) : null}
      {/* method="post": se o JavaScript falhar, a senha não vai para a URL */}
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
          erro={errors.login?.message}
          {...register('login', { setValueAs: semEspacosNasPontas })}
        />
        <CampoDeSenha rotulo="Senha" autoComplete="current-password" erro={errors.senha?.message} {...register('senha')} />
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
          {rotuloDoEnvio(espera.segundos, isSubmitting, { parado: 'Entrar', enviando: 'Entrando…' })}
        </button>
      </form>
      <p className={estilos.rodape}>
        Ainda não tem conta?{' '}
        {/* o estado leva o caminho de volta para a tela de criar conta */}
        <Link to="/cadastro" state={estadoDeVolta(local.state)}>
          Criar conta
        </Link>
      </p>
    </MolduraDeAcesso>
  )
}
