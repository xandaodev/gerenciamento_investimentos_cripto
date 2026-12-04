import { useId, useState } from 'react'

import { ControleSegmentado } from '../../componentes/ControleSegmentado'
import { CampoDeTexto } from '../../formularios/CampoDeTexto'
import campos from '../../formularios/CampoDeTexto.module.css'
import { inicioDoDia, problemaDoPeriodo, temFiltros, type FiltrosDasTransacoes, type TipoDoFiltro } from './transacoes'
import estilos from './Transacoes.module.css'

type ValorDoTipo = TipoDoFiltro | 'TODOS'

const TIPOS = [
  { valor: 'TODOS', rotulo: 'Todas' },
  { valor: 'COMPRA', rotulo: 'Compras' },
  { valor: 'VENDA', rotulo: 'Vendas' },
] as const satisfies readonly { valor: ValorDoTipo; rotulo: string }[]

interface PropriedadesDoDia {
  readonly rotulo: string
  // o dia da URL (nulo sem filtro)
  readonly valor: string | null
  readonly aoMudar: (dia: string | null) => void
  readonly erro?: string | undefined
}

// Um dia do período. O campo guarda o que a pessoa digita, e a URL só muda com
// um dia completo (ou vazio): o campo de data passa por anos como 0002 enquanto
// ela digita 2026, e trocar a URL a cada tecla apagaria o que foi digitado.
// Uma mudança na URL vinda de fora (limpar os filtros, voltar) chega ao campo
function CampoDeDia({ rotulo, valor, aoMudar, erro }: PropriedadesDoDia) {
  const [digitado, setDigitado] = useState(valor ?? '')
  const [valorAnterior, setValorAnterior] = useState(valor)
  if (valor !== valorAnterior) {
    // ajuste do estado durante o render, como a documentação do React indica
    setValorAnterior(valor)
    setDigitado(valor ?? '')
  }
  return (
    <CampoDeTexto
      rotulo={rotulo}
      type="date"
      numerico
      value={digitado}
      erro={erro}
      onChange={(evento) => {
        const dia = evento.target.value
        setDigitado(dia)
        if (dia === '') aoMudar(null)
        else if (inicioDoDia(dia) !== null) aoMudar(dia)
      }}
    />
  )
}

interface Propriedades {
  readonly filtros: FiltrosDasTransacoes
  // os tickers do seletor de ativo
  readonly ativos: readonly string[]
  readonly aoMudar: (mudanca: Partial<FiltrosDasTransacoes>) => void
  readonly aoLimpar: () => void
}

// Os filtros da lista (BUSINESS_RULES §22.7): ativo, tipo e período, com os
// dois dias inclusivos. Cada mudança vai para a URL e volta à primeira página
export function FiltrosDasTransacoes({ filtros, ativos, aoMudar, aoLimpar }: Propriedades) {
  const idDoAtivo = useId()
  const problema = problemaDoPeriodo(filtros)
  return (
    <section className={estilos.filtros} aria-label="Filtros">
      <div className={campos.campo}>
        <label htmlFor={idDoAtivo} className={campos.rotulo}>
          Ativo
        </label>
        <select
          id={idDoAtivo}
          className={campos.entrada}
          value={filtros.ativo ?? ''}
          onChange={(evento) => {
            aoMudar({ ativo: evento.target.value === '' ? null : evento.target.value })
          }}
        >
          <option value="">Todos os ativos</option>
          {ativos.map((ticker) => (
            <option key={ticker} value={ticker}>
              {ticker}
            </option>
          ))}
        </select>
      </div>
      <div className={campos.campo}>
        <span className={campos.rotulo} aria-hidden="true">
          Tipo
        </span>
        <ControleSegmentado
          rotulo="Tipo"
          opcoes={TIPOS}
          valor={filtros.tipo ?? 'TODOS'}
          aoMudar={(tipo) => {
            aoMudar({ tipo: tipo === 'TODOS' ? null : tipo })
          }}
          classe={estilos.tipos}
        />
      </div>
      <CampoDeDia
        rotulo="De"
        valor={filtros.de}
        aoMudar={(de) => {
          aoMudar({ de })
        }}
      />
      <CampoDeDia
        rotulo="Até"
        valor={filtros.ate}
        erro={problema ?? undefined}
        aoMudar={(ate) => {
          aoMudar({ ate })
        }}
      />
      {temFiltros(filtros) ? (
        <button type="button" className={estilos.limpar} onClick={aoLimpar}>
          Limpar filtros
        </button>
      ) : null}
    </section>
  )
}
