import { EstadoVazio } from '../componentes/EstadoVazio'
import estilos from './Pagina.module.css'

interface Propriedades {
  readonly titulo: string
  // item do PLANO_ETAPAS.md que entrega a tela
  readonly etapa: string
}

// Lugar das telas que ainda não existem: a rota já existe, com título e
// navegação; o conteúdo chega no item indicado
export function PaginaEmConstrucao({ titulo, etapa }: Propriedades) {
  return (
    <>
      <title>{`${titulo} · CriptoVision`}</title>
      <h1 className={estilos.titulo}>{titulo}</h1>
      <EstadoVazio titulo="Em construção">Esta tela chega na etapa {etapa}.</EstadoVazio>
    </>
  )
}
