import { useQueryClient } from '@tanstack/react-query'

import { ErroDaApi } from '../../api/cliente-http'
import { mensagemDoErro } from '../../api/erros'
import { useExcluirTransacao } from '../../api/gerado/criptovision'
import type { TransacaoDoUsuario } from '../../api/gerado/modelos'
import botoes from '../../componentes/botoes.module.css'
import { classes } from '../../componentes/classes'
import { Dialogo } from '../../componentes/Dialogo'
import { formatarMoeda, formatarPreco } from '../../formatacao/formatacao'
import { descricaoDaTransacao } from './transacoes'
import estilos from './Transacoes.module.css'

interface Propriedades {
  readonly transacao: TransacaoDoUsuario
  readonly aoFechar: () => void
  readonly aoExcluir: (transacao: TransacaoDoUsuario) => void
}

// A confirmação da exclusão (BUSINESS_RULES §22.7). O backend refaz o
// histórico sem a transação: se uma venda posterior ficaria sem saldo, ele
// recusa (409), e a mensagem dele aparece aqui, com o diálogo aberto
export function ExclusaoDaTransacao({ transacao, aoFechar, aoExcluir }: Propriedades) {
  const clienteDeConsultas = useQueryClient()
  const exclusao = useExcluirTransacao()
  const id = transacao.id

  async function excluir() {
    if (id === undefined) return
    try {
      await exclusao.mutateAsync({ id })
      // o resumo, os ativos, a evolução e as listas mudaram
      await clienteDeConsultas.invalidateQueries()
      aoExcluir(transacao)
    } catch (erro) {
      // já excluída (em outra aba): a lista precisa ser buscada de novo
      if (erro instanceof ErroDaApi && erro.status === 404) void clienteDeConsultas.invalidateQueries()
    }
  }

  const ticker = transacao.ticker ?? ''
  return (
    <Dialogo titulo="Excluir transação" aoFechar={aoFechar}>
      <div className={estilos.exclusao}>
        <p>Excluir esta transação?</p>
        <p className={estilos.resumoDaExclusao}>
          <strong>{descricaoDaTransacao(transacao)}</strong>
          <span className="numero">
            {formatarMoeda(transacao.valorTotal ?? '0', 'USD')} a {formatarPreco(transacao.precoUnitario ?? '0', 'USD')}
          </span>
        </p>
        <p className={estilos.apoio}>
          O histórico de {ticker} é refeito sem ela: o saldo, o preço médio e o lucro realizado mudam. Não dá para
          desfazer.
        </p>
        {exclusao.isError ? (
          <p className={estilos.erroGeral} role="alert">
            {mensagemDoErro(exclusao.error)}
          </p>
        ) : null}
        <div className={estilos.botoesDaExclusao}>
          <button type="button" className={botoes.secundario} onClick={aoFechar} disabled={exclusao.isPending}>
            Cancelar
          </button>
          <button
            type="button"
            className={classes(botoes.primario, estilos.botaoDeExcluir)}
            disabled={exclusao.isPending}
            onClick={() => {
              void excluir()
            }}
          >
            {exclusao.isPending ? 'Excluindo…' : 'Excluir'}
          </button>
        </div>
      </div>
    </Dialogo>
  )
}
