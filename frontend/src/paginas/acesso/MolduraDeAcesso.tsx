import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'

import { Logo } from '../../layout/Logo'
import { caminhoDeVolta, VerificandoSessao } from '../../sessao/RotaPrivada'
import { useSessao } from '../../sessao/sessao'
import estilos from './Acesso.module.css'

// Moldura das telas de entrar e de criar conta (não desenhadas no DESIGN.md:
// seguem os tokens e os componentes dele). Quem já está conectado volta para
// onde queria ir; enquanto a sessão é verificada ao abrir o app, um esqueleto,
// para o formulário não piscar antes do redirecionamento.
export function MolduraDeAcesso({ titulo, children }: { readonly titulo: string; readonly children: ReactNode }) {
  const { sessao } = useSessao()
  const local = useLocation()

  if (sessao.situacao === 'autenticada') {
    return <Navigate to={caminhoDeVolta(local.state)} replace />
  }
  if (sessao.situacao === 'verificando') return <VerificandoSessao />

  return (
    <main className={estilos.pagina}>
      <title>{`${titulo} · CriptoVision`}</title>
      <div className={estilos.cartao}>
        <Logo />
        <h1 className={estilos.titulo}>{titulo}</h1>
        {children}
      </div>
    </main>
  )
}
