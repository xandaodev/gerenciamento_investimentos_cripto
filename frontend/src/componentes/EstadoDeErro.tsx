import { codigoParaSuporte, mensagemDoErro } from '../api/erros'
import { classes } from './classes'
import estilos from './Estado.module.css'
import botoes from './botoes.module.css'

interface Propriedades {
  readonly erro: unknown
  readonly titulo?: string
  readonly aoTentarDeNovo?: () => void
}

// Erro de uma consulta: a mensagem da API (ou uma pelo status), o código para o
// suporte e, quando faz sentido, o botão de tentar de novo. role="alert" faz o
// leitor de tela anunciar o erro quando ele aparece.
export function EstadoDeErro({ erro, titulo = 'Não foi possível carregar', aoTentarDeNovo }: Propriedades) {
  const codigo = codigoParaSuporte(erro)
  return (
    <section className={classes(estilos.estado, estilos.erro)} role="alert">
      <h2 className={estilos.titulo}>{titulo}</h2>
      <p className={estilos.texto}>{mensagemDoErro(erro)}</p>
      {codigo ? (
        <p className={estilos.codigo}>
          Código para o suporte: <span className="numero">{codigo}</span>
        </p>
      ) : null}
      {aoTentarDeNovo ? (
        <button type="button" className={botoes.secundario} onClick={aoTentarDeNovo}>
          Tentar de novo
        </button>
      ) : null}
    </section>
  )
}
