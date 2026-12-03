// Mensagens do Zod em português. Os schemas gerados pelo Orval
// (src/api/gerado/zod) usam o Zod global, então esta configuração vale para
// eles também. Importado uma vez, no main.tsx (e no setup dos testes).
//
// O locale pt-BR do Zod cobre tudo, mas fala como programador ("esperava que o
// texto tivesse >= 3 caracteres"). Os casos comuns em formulário ganham uma
// frase de gente; o resto cai no locale.
import * as zod from 'zod'

function caracteres(quantidade: number | bigint): string {
  return `${String(quantidade)} ${Number(quantidade) === 1 ? 'caractere' : 'caracteres'}`
}

export function mensagemDoFormulario(problema: zod.core.$ZodRawIssue): string | undefined {
  if (problema.code === 'too_small' && problema.origin === 'string') {
    return Number(problema.minimum) <= 1 ? 'Preencha este campo.' : `Use pelo menos ${caracteres(problema.minimum)}.`
  }
  if (problema.code === 'too_big' && problema.origin === 'string') {
    return `Use no máximo ${caracteres(problema.maximum)}.`
  }
  if (problema.code === 'invalid_type' && problema.input === undefined) {
    return 'Preencha este campo.'
  }
  return undefined
}

zod.config(zod.locales.ptBR())
zod.config({
  customError: mensagemDoFormulario,
  // sem o "JIT" do Zod, que testa new Function(""): a CSP (sem 'unsafe-eval')
  // bloqueia o teste e acusa uma violação no console, mesmo com o erro tratado
  jitless: true,
})
