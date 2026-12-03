import { Navigate, useLocation } from 'react-router'

import { Logo } from '../layout/Logo'
import { caminhoDeVolta } from '../sessao/RotaPrivada'
import { useSessao } from '../sessao/sessao'
import estilos from './Pagina.module.css'

// Provisória: as telas de entrar e de criar conta chegam na 2.6. Quem já está
// conectado volta para onde queria ir.
export function PaginaDeAcesso({ titulo }: { readonly titulo: string }) {
  const { sessao } = useSessao()
  const local = useLocation()

  if (sessao.situacao === 'autenticada') {
    return <Navigate to={caminhoDeVolta(local.state)} replace />
  }

  return (
    <main className={estilos.avulsa}>
      <title>{`${titulo} · CriptoVision`}</title>
      <Logo />
      <h1 className={estilos.titulo}>{titulo}</h1>
      <p>Esta tela chega na etapa 2.6.</p>
    </main>
  )
}
