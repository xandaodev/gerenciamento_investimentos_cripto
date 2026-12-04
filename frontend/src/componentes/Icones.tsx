// Ícones de traço fino, sem preenchimento (DESIGN.md §4), desenhados com
// currentColor para herdar a cor do texto. São decorativos: quem rotula é o
// texto ao lado ou o aria-label do botão.
import type { ReactNode } from 'react'

function Icone({ tamanho, children }: { tamanho: number; children: ReactNode }) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export function IconeInicio() {
  return (
    <Icone tamanho={20}>
      <path d="M3 17V9l7-5 7 5v8h-5v-5H8v5Z" />
    </Icone>
  )
}

export function IconeAtivos() {
  return (
    <Icone tamanho={20}>
      <path d="M3 16h14M5 13V8M10 13V4M15 13v-3" />
    </Icone>
  )
}

export function IconeSimular() {
  return (
    <Icone tamanho={20}>
      <path d="M3 15l4-5 3 3 6-8" />
      <path d="M13 5h3v3" />
    </Icone>
  )
}

export function IconeMaisOpcoes() {
  return (
    <Icone tamanho={20}>
      <circle cx="4" cy="10" r="1.2" />
      <circle cx="10" cy="10" r="1.2" />
      <circle cx="16" cy="10" r="1.2" />
    </Icone>
  )
}

export function IconeAdicionar({ tamanho = 14 }: { tamanho?: number }) {
  return (
    <Icone tamanho={tamanho}>
      <path d="M10 3v14M3 10h14" strokeWidth="2.2" />
    </Icone>
  )
}

export function IconeConta() {
  return (
    <Icone tamanho={18}>
      <circle cx="10" cy="7" r="3.2" />
      <path d="M3.5 17c.9-3.2 3.4-5 6.5-5s5.6 1.8 6.5 5" />
    </Icone>
  )
}

export function IconeFechar() {
  return (
    <Icone tamanho={16}>
      <path d="M4 4l12 12M16 4 4 16" />
    </Icone>
  )
}
