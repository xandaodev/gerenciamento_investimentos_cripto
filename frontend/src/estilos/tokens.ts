// Cores do DESIGN.md §2 para quem não lê variáveis CSS (os gráficos desenham em
// canvas). Os valores têm de ser os mesmos de tokens.css: tokens.test.ts confere.
export const cores = {
  bg: '#0b1115',
  surface: '#111a1f',
  surfaceRaised: '#142026',
  border: '#1e2a31',
  borderStrong: '#2a3a42',
  text: '#e3ecef',
  textMuted: '#8fa3ad',
  textSubtle: '#7f939c',
  accent: '#8fd3e8',
  onAccent: '#08202a',
  accentTintBg: '#0f1e25',
  accentTintBorder: '#23404c',
  up: '#7fdba6',
  down: '#f38d84',
  warning: '#f2b880',
  warningBg: '#1f1a12',
  warningBorder: '#4a3a22',
  chartGrid: '#1e2a31',
  benchCdi: '#c9d3d7',
  benchIbov: '#f2b880',
  benchBtc: '#7f939c',
  alloc1: '#8fd3e8',
  alloc2: '#5e9db0',
  alloc3: '#3e6b7a',
  alloc4: '#2a3a42',
} as const

export const fontes = {
  sans: "'IBM Plex Sans', system-ui, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, monospace",
} as const
