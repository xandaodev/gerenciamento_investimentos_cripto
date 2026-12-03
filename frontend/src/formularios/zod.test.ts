import { describe, expect, it } from 'vitest'
import * as zod from 'zod'

function primeiraMensagem(esquema: zod.ZodType, valor: unknown): string | undefined {
  const resultado = esquema.safeParse(valor)
  return resultado.success ? undefined : resultado.error.issues[0]?.message
}

describe('mensagens do Zod', () => {
  it('falam de tamanho de texto como gente', () => {
    expect(primeiraMensagem(zod.string().min(3), 'ab')).toBe('Use pelo menos 3 caracteres.')
    expect(primeiraMensagem(zod.string().max(60), 'x'.repeat(61))).toBe('Use no máximo 60 caracteres.')
    expect(primeiraMensagem(zod.string().max(1), 'xy')).toBe('Use no máximo 1 caractere.')
  })

  it('pedem para preencher o campo vazio ou ausente', () => {
    expect(primeiraMensagem(zod.string().min(1), '')).toBe('Preencha este campo.')
    expect(primeiraMensagem(zod.object({ login: zod.string() }), {})).toBe('Preencha este campo.')
  })

  it('o resto vem do locale pt-BR', () => {
    expect(primeiraMensagem(zod.string().regex(/^\d+$/), 'abc')).toMatch(/inválid/i)
  })

  it('não usa eval, que a CSP bloqueia', () => {
    expect(zod.core.globalConfig.jitless).toBe(true)
  })
})
