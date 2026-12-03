import { useEffect, useId, useRef, useState } from 'react'

import { mensagemDoErro } from '../api/erros'
import { IconeConta } from '../componentes/Icones'
import { useSessao } from '../sessao/sessao'
import { useSair } from '../sessao/useSair'
import estilos from './MenuDaConta.module.css'

// Menu da conta no cabeçalho desktop, no padrão "disclosure" (botão com
// aria-expanded que mostra um painel), mais simples e previsível que um
// role="menu", que exigiria navegação por setas. Fecha com Esc (devolvendo o
// foco ao botão) e com clique fora. Ao sair, o painel fica aberto até o servidor
// responder, para mostrar o erro se ele não confirmar.
export function MenuDaConta() {
  const { sessao } = useSessao()
  const { sair, saindo, erro } = useSair()
  const [aberto, setAberto] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const idDoPainel = useId()

  useEffect(() => {
    if (!aberto) return
    function aoClicar(evento: PointerEvent) {
      if (evento.target instanceof Node && !raiz.current?.contains(evento.target)) setAberto(false)
    }
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        setAberto(false)
        botao.current?.focus()
      }
    }
    document.addEventListener('pointerdown', aoClicar)
    document.addEventListener('keydown', aoTeclar)
    return () => {
      document.removeEventListener('pointerdown', aoClicar)
      document.removeEventListener('keydown', aoTeclar)
    }
  }, [aberto])

  const login = sessao.situacao === 'autenticada' ? sessao.login : null

  return (
    <div className={estilos.menu} ref={raiz}>
      <button
        ref={botao}
        type="button"
        className={estilos.avatar}
        aria-label="Conta"
        aria-expanded={aberto}
        aria-controls={idDoPainel}
        onClick={() => {
          setAberto((estava) => !estava)
        }}
      >
        {login ? <span aria-hidden="true">{login.slice(0, 2).toUpperCase()}</span> : <IconeConta />}
      </button>
      <div id={idDoPainel} className={estilos.painel} hidden={!aberto}>
        {login ? <p className={estilos.login}>Conectado como {login}</p> : null}
        <button
          type="button"
          className={estilos.item}
          disabled={saindo}
          onClick={() => {
            void sair()
          }}
        >
          {saindo ? 'Saindo…' : 'Sair'}
        </button>
        {erro ? (
          <p className={estilos.erro} role="alert">
            Não foi possível sair: {mensagemDoErro(erro)}
          </p>
        ) : null}
      </div>
    </div>
  )
}
