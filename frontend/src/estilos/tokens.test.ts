import { describe, expect, it } from 'vitest'

import css from './tokens.css?raw'
import { cores } from './tokens'

// camelCase → kebab-case: surfaceRaised → surface-raised, alloc1 → alloc-1
function nomeDaVariavel(chave: string): string {
  return `--${chave.replace(/([A-Z0-9])/g, '-$1').toLowerCase()}`
}

describe('tokens', () => {
  it('as cores de tokens.ts são as mesmas de tokens.css', () => {
    for (const [chave, valor] of Object.entries(cores)) {
      const variavel = nomeDaVariavel(chave)
      expect(css, `${variavel} em tokens.css`).toContain(`${variavel}: ${valor};`)
    }
  })

  it('tokens.css não tem cor que falte em tokens.ts', () => {
    const declaradas = [...css.matchAll(/(--[a-z0-9-]+): #[0-9a-f]{6};/g)].map(([, nome]) => nome)
    const conhecidas = Object.keys(cores).map(nomeDaVariavel)
    expect(declaradas.sort()).toEqual(conhecidas.sort())
  })
})
