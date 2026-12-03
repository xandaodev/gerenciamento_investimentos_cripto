import { useCallback, useEffect, useState } from 'react'

// Contagem de segundos até poder tentar de novo, depois de um 429. O botão de
// enviar fica desligado enquanto ela não chega a zero
export function useContagemRegressiva() {
  const [segundos, setSegundos] = useState(0)

  useEffect(() => {
    if (segundos <= 0) return
    const proximo = window.setTimeout(() => {
      setSegundos((restantes) => restantes - 1)
    }, 1000)
    return () => {
      window.clearTimeout(proximo)
    }
  }, [segundos])

  const iniciar = useCallback((novos: number) => {
    setSegundos(Math.max(0, Math.ceil(novos)))
  }, [])

  return { segundos, iniciar }
}

// "0:42", "14:59": o Retry-After do limite de falhas por login chega a 15 minutos
export function formatarEspera(segundos: number): string {
  const minutos = Math.floor(segundos / 60)
  const resto = segundos % 60
  return `${String(minutos)}:${String(resto).padStart(2, '0')}`
}
