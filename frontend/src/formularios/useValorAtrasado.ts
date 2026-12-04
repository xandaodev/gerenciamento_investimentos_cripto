import { useEffect, useState } from 'react'

// O valor depois de a pessoa parar de digitar por um tempo: evita uma consulta
// à API a cada tecla (o ticker da Nova transação). O valor inicial vale na hora
export function useValorAtrasado<T>(valor: T, atrasoMs: number): T {
  const [atrasado, setAtrasado] = useState(valor)
  useEffect(() => {
    const espera = setTimeout(() => {
      setAtrasado(valor)
    }, atrasoMs)
    return () => {
      clearTimeout(espera)
    }
  }, [valor, atrasoMs])
  return atrasado
}
