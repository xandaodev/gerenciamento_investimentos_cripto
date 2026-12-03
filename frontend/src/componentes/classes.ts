// Junta nomes de classe, pulando os vazios: classes(estilos.a, ativo && estilos.b).
// As classes dos CSS Modules vêm tipadas como string | undefined.
export function classes(...nomes: readonly (string | false | null | undefined)[]): string {
  return nomes.filter(Boolean).join(' ')
}
