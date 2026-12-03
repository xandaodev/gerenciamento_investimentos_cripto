import DecimalBase from 'decimal.js'

// Decimal com o mesmo contexto do backend (MathContext.DECIMAL128): 34 dígitos
// significativos e arredondamento HALF_UP. O padrão do decimal.js (20 dígitos e
// HALF_EVEN) daria resultados diferentes dos da API. Todo valor financeiro do
// front passa por aqui, nunca por number.
export const Decimal = DecimalBase.clone({
  precision: 34,
  rounding: DecimalBase.ROUND_HALF_UP,
})

export type Decimal = DecimalBase

// Os valores do /api/v1 chegam como texto em notação simples ("68420.12")
export type ValorDecimal = string | Decimal
