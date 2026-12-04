import { useLocation, useNavigate, useOutletContext, useParams } from 'react-router'

import { ErroDaApi } from '../../api/cliente-http'
import { useBuscarTransacao } from '../../api/gerado/criptovision'
import { Dialogo } from '../../componentes/Dialogo'
import { Esqueleto } from '../../componentes/Esqueleto'
import { EstadoDeErro } from '../../componentes/EstadoDeErro'
import { EstadoVazio } from '../../componentes/EstadoVazio'
import { FormularioDaTransacao } from '../nova-transacao/FormularioDaTransacao'
import type { TransacaoRegistrada } from '../nova-transacao/nova-transacao'

// O que a lista de Transações passa ao diálogo de edição, aberto sobre ela
export interface ContextoDaLista {
  readonly aoAlterar: (alterada: TransacaoRegistrada) => void
}

function idDaRota(parametro: string | undefined): number | null {
  if (parametro === undefined || !/^\d{1,18}$/.test(parametro)) return null
  const id = Number(parametro)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

// Editar transação (etapa 2.9b): o formulário da Nova transação num diálogo
// sobre a lista, em /transacoes/42/editar, com os filtros da lista na URL.
// Salvo, volta à lista com a confirmação
export function PaginaEditarTransacao() {
  const parametros = useParams()
  const local = useLocation()
  const navegar = useNavigate()
  const { aoAlterar } = useOutletContext<ContextoDaLista>()
  const id = idDaRota(parametros.id)
  const consulta = useBuscarTransacao(id ?? 0, { query: { enabled: id !== null } })

  function fechar() {
    // volta para a lista de onde veio; aberta direto pelo endereço, para a
    // lista com os mesmos filtros
    if (local.key === 'default') void navegar(`/transacoes${local.search}`, { replace: true })
    else void navegar(-1)
  }

  let conteudo
  if (id === null || (consulta.error instanceof ErroDaApi && consulta.error.status === 404)) {
    conteudo = (
      <EstadoVazio titulo="Transação não encontrada">Ela pode ter sido excluída. Volte à lista e confira.</EstadoVazio>
    )
  } else if (consulta.data !== undefined) {
    conteudo = (
      <FormularioDaTransacao
        key={id}
        modo={{ tipo: 'edicao', transacao: consulta.data }}
        aoRegistrar={(alterada) => {
          aoAlterar(alterada)
          fechar()
        }}
      />
    )
  } else if (consulta.isError) {
    conteudo = (
      <EstadoDeErro
        erro={consulta.error}
        titulo="Não foi possível carregar a transação"
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    )
  } else {
    conteudo = (
      <div aria-busy="true">
        <span className="somente-leitor">Carregando a transação</span>
        <Esqueleto altura="420px" />
      </div>
    )
  }

  return (
    <>
      <title>Editar transação · CriptoVision</title>
      <Dialogo titulo="Editar transação" aoFechar={fechar}>
        {conteudo}
      </Dialogo>
    </>
  )
}
