import { Navigate, Outlet, useLocation } from 'react-router'

import { Esqueleto } from '../componentes/Esqueleto'
import { EstadoDeErro } from '../componentes/EstadoDeErro'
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

// Enquanto a sessão é verificada ao abrir o app, um esqueleto
export function VerificandoSessao() {
  return (
    <div className={estilos.verificando} aria-busy="true">
      <span className="somente-leitor">Carregando</span>
      <Esqueleto altura="48px" />
    </div>
  )
}

// Rotas que exigem sessão (decisão AM). Sem sessão, o /entrar, lembrando de onde
// o usuário veio; depois do "Sair", não: quem entrar em seguida (outra pessoa,
// talvez) começa do início
export function RotaPrivada() {
  const { sessao, tentarDeNovo } = useSessao()
  const local = useLocation()

  if (sessao.situacao === 'verificando') return <VerificandoSessao />

  if (sessao.situacao === 'indisponivel') {
    return (
      <main className={estilos.indisponivel}>
        <title>Erro · CriptoVision</title>
        <EstadoDeErro
          erro={sessao.erro}
          titulo="Não foi possível verificar a sua sessão"
          aoTentarDeNovo={() => {
            void tentarDeNovo()
          }}
        />
      </main>
    )
  }

  if (sessao.situacao === 'anonima') {
    const estado = sessao.motivo === 'saiu' ? undefined : { de: local }
    return <Navigate to="/entrar" replace state={estado} />
  }

  return <Outlet />
}
