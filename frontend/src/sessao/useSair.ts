import { useCallback, useState } from 'react'

import { useSessao } from './sessao'

// O "Sair" do menu da conta e da tela Mais. Se o servidor não confirmar o
// encerramento, a sessão continua (o cookie seguiria valendo e um recarregamento
// a recuperaria) e o erro aparece para o usuário tentar de novo
export function useSair() {
  const { sair } = useSessao()
  const [saindo, setSaindo] = useState(false)
  const [erro, setErro] = useState<unknown>(null)

  const executar = useCallback(async () => {
    setErro(null)
    setSaindo(true)
    try {
      await sair()
    } catch (falha) {
      setErro(falha)
    } finally {
      setSaindo(false)
    }
  }, [sair])

  return { sair: executar, saindo, erro }
}
