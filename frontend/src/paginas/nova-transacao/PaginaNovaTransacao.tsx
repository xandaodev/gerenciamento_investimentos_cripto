import { useLocation, useNavigate, useSearchParams } from 'react-router'

import { Dialogo } from '../../componentes/Dialogo'
import { PARAMETRO_DO_ATIVO } from '../ativos/ativos'
import { FormularioDaTransacao } from './FormularioDaTransacao'
import { estadoDaTransacaoRegistrada } from './nova-transacao'

// Nova transação (etapa 2.9a): um diálogo sobre o app, em tela cheia no
// celular. /transacoes/nova?ativo=BTC chega com o ativo escolhido (o
// "Comprar / vender" da tela de Ativos). Registrada a transação, abre a tela do
// ativo com a confirmação.
export function PaginaNovaTransacao() {
  const [busca] = useSearchParams()
  const local = useLocation()
  const navegar = useNavigate()

  function fechar() {
    // volta para onde a pessoa estava; aberta direto pelo endereço, vai ao início
    if (local.key === 'default') void navegar('/', { replace: true })
    else void navegar(-1)
  }

  return (
    <>
      <title>Nova transação · CriptoVision</title>
      <Dialogo titulo="Nova transação" aoFechar={fechar}>
        <FormularioDaTransacao
          modo={{ tipo: 'nova', tickerInicial: busca.get(PARAMETRO_DO_ATIVO) ?? '' }}
          aoRegistrar={(registrada) => {
            // replace: voltar depois não reabre o formulário já enviado
            void navegar(`/ativos/${encodeURIComponent(registrada.ticker)}`, {
              replace: true,
              state: estadoDaTransacaoRegistrada(registrada),
            })
          }}
        />
      </Dialogo>
    </>
  )
}
