import { Link } from 'react-router'

import estilos from './Logo.module.css'

// "cripto" + "vision", a segunda parte em mono e accent (DESIGN.md §4)
export function Logo() {
  return (
    <Link to="/" className={estilos.logo} aria-label="CriptoVision, página inicial">
      <span aria-hidden="true">
        cripto<span className={estilos.vision}>vision</span>
      </span>
    </Link>
  )
}
