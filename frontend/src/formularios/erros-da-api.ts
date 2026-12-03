// Erros de validação da API (ProblemDetail com a lista "erros") viram erros dos
// campos do formulário, para aparecerem ao lado de cada campo. O que não é de
// um campo conhecido vai para o erro geral do formulário (root.servidor).
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'

import { ErroDaApi } from '../api/cliente-http'
import { mensagemDoErro } from '../api/erros'

export const ERRO_GERAL = 'root.servidor' as const

export function aplicarErrosDaApi<Campos extends FieldValues>(
  erro: unknown,
  setError: UseFormSetError<Campos>,
  camposDoFormulario: readonly Path<Campos>[],
): void {
  const errosDeCampo = erro instanceof ErroDaApi ? (erro.problema?.erros ?? []) : []
  let algumCampo = false
  for (const { campo, mensagem } of errosDeCampo) {
    const conhecido = camposDoFormulario.find((nome) => nome === campo)
    if (conhecido && mensagem) {
      setError(conhecido, { type: 'servidor', message: mensagem })
      algumCampo = true
    }
  }
  if (!algumCampo) {
    setError(ERRO_GERAL, { type: 'servidor', message: mensagemDoErro(erro) })
  }
}
