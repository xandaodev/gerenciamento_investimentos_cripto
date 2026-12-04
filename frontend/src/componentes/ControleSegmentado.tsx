import { classes } from './classes'
import estilos from './ControleSegmentado.module.css'

interface Opcao<T extends string> {
  readonly valor: T
  readonly rotulo: string
}

interface Propriedades<T extends string> {
  // nome do grupo para o leitor de tela ("Moeda de exibição")
  readonly rotulo: string
  readonly opcoes: readonly Opcao<T>[]
  readonly valor: T
  readonly aoMudar: (valor: T) => void
  // segmentos (BRL/USD, Compra/Venda) ou chips (períodos e timeframes, com o
  // ativo em accent)
  readonly variante?: 'segmentos' | 'chips'
  // classe a mais no grupo (largura) e em cada opção (a cor da Compra e da
  // Venda, DESIGN.md §4)
  readonly classe?: string | undefined
  readonly classeDaOpcao?: (valor: T) => string | undefined
}

// Controle segmentado (DESIGN.md §4): botões com aria-pressed num grupo
// rotulado. Serve ao BRL/USD, ao Compra/Venda, aos modos das telas e, como
// chips, aos períodos dos gráficos.
export function ControleSegmentado<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  variante = 'segmentos',
  classe,
  classeDaOpcao,
}: Propriedades<T>) {
  return (
    <div
      className={classes(estilos.grupo, variante === 'chips' && estilos.chips, classe)}
      role="group"
      aria-label={rotulo}
    >
      {opcoes.map((opcao) => (
        <button
          key={opcao.valor}
          type="button"
          className={classes(estilos.opcao, classeDaOpcao?.(opcao.valor))}
          aria-pressed={opcao.valor === valor}
          onClick={() => {
            aoMudar(opcao.valor)
          }}
        >
          {opcao.rotulo}
        </button>
      ))}
    </div>
  )
}
