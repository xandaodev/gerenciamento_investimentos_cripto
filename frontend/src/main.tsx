import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

// fontes servidas pelo próprio site (só o subconjunto latino, que cobre o
// português): um CDN de fontes receberia o IP de cada usuário
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './estilos.css'

import { App } from './App'

const raiz = document.getElementById('root')
if (!raiz) {
  throw new Error('Elemento #root não encontrado no index.html.')
}

createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
