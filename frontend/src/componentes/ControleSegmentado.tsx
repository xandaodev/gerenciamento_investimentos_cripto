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
}

// Controle segmentado (DESIGN.md §4): botões com aria-pressed num grupo
// rotulado. Serve ao BRL/USD, ao Compra/Venda e aos modos das telas.
export function ControleSegmentado<T extends string>({ rotulo, opcoes, valor, aoMudar }: Propriedades<T>) {
  return (
    <div className={estilos.grupo} role="group" aria-label={rotulo}>
      {opcoes.map((opcao) => (
        <button
          key={opcao.valor}
          type="button"
          className={estilos.opcao}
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
