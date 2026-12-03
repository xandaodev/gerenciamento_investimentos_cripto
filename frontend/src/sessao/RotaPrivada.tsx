import { Navigate, Outlet, useLocation } from 'react-router'

import { Esqueleto } from '../componentes/Esqueleto'
import estilos from './RotaPrivada.module.css'
import { useSessao } from './sessao'

interface EstadoDeVolta {
  readonly de?: { readonly pathname?: unknown; readonly search?: unknown; readonly hash?: unknown }
}

// Para onde voltar depois de entrar: o caminho que levou ao /entrar, só se for
// do próprio app (começa com uma barra só, nunca "//outro-site")
export function caminhoDeVolta(estado: unknown): string {
  const de = (estado as EstadoDeVolta | null)?.de
  if (typeof de?.pathname !== 'string' || !de.pathname.startsWith('/') || de.pathname.startsWith('//')) return '/'
  const busca = typeof de.search === 'string' ? de.search : ''
  const ancora = typeof de.hash === 'string' ? de.hash : ''
  return `${de.pathname}${busca}${ancora}`
}

// Rotas que exigem sessão (decisão AM): enquanto a sessão é verificada, um
// esqueleto; sem sessão, o /entrar, lembrando de onde o usuário veio
export function RotaPrivada() {
  const { sessao } = useSessao()
  const local = useLocation()

  if (sessao.situacao === 'verificando') {
    return (
      <div className={estilos.verificando} aria-busy="true">
        <span className="somente-leitor">Carregando</span>
        <Esqueleto altura="48px" />
      </div>
    )
  }

  if (sessao.situacao === 'anonima') {
    return <Navigate to="/entrar" replace state={{ de: local }} />
  }

  return <Outlet />
}
