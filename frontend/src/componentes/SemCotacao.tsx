// Valor de um ativo sem cotação: um traço para quem vê, o motivo para o leitor
// de tela. Nunca zero (CLAUDE.md, "Quotes")
export function SemCotacao() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="somente-leitor">sem cotação</span>
    </>
  )
}
