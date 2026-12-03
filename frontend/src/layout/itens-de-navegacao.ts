// Itens da navegação principal. Alocação, Alertas e Imposto de Renda ficam fora
// até existirem (decisão I do PLANO_ETAPAS.md)
export const ITENS_DE_NAVEGACAO = [
  { rotulo: 'Visão geral', caminho: '/' },
  { rotulo: 'Ativos', caminho: '/ativos' },
  { rotulo: 'Transações', caminho: '/transacoes' },
  { rotulo: 'Simulações', caminho: '/simulacoes' },
] as const

export const CAMINHO_NOVA_TRANSACAO = '/transacoes/nova'
