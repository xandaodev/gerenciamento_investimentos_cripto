import estilos from './Esqueleto.module.css'

interface Propriedades {
  readonly largura?: string
  readonly altura?: string
}

// Lugar de um conteúdo que ainda está carregando. Só visual: quem anuncia o
// carregamento ao leitor de tela é o contêiner, com aria-busy.
export function Esqueleto({ largura = '100%', altura = '1em' }: Propriedades) {
  return <span className={estilos.esqueleto} style={{ width: largura, height: altura }} aria-hidden="true" />
}
