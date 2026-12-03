// O eixo do tempo dos gráficos na hora de quem usa o app.
//
// O lightweight-charts trata todo horário como UTC: põe as marcas de dia, mês e
// ano na meia-noite UTC. Mostrar esse horário no fuso local daria rótulos
// trocados (a marca de 1º de dezembro, às 21h de 30/11 em Brasília, sairia
// "nov."). A saída que a própria biblioteca recomenda é deslocar cada instante
// pelo fuso local, para o "UTC" do gráfico ser a hora do relógio de quem vê, e
// formatar tudo como UTC.
import { TickMarkType, type Time, type UTCTimestamp } from 'lightweight-charts'

import {
  formatarAno,
  formatarDataEHora,
  formatarDiaDoInstante,
  formatarDiaEMes,
  formatarHorario,
  formatarMes,
} from '../formatacao/tempo'

// já deslocado: formatar como UTC
const FUSO_DO_GRAFICO = 'UTC'

// Instante da API → segundos do gráfico (a hora local escrita como se fosse UTC)
export function tempoNoFusoLocal(instante: string): UTCTimestamp {
  const ms = Date.parse(instante)
  const deslocamentoMs = -new Date(ms).getTimezoneOffset() * 60_000
  return Math.floor((ms + deslocamentoMs) / 1000) as UTCTimestamp
}

// Instante da API → segundos do gráfico, sem deslocar: para o que é medido no
// dia UTC, como as velas diárias da Binance (decisão AK)
export function tempoEmUtc(instante: string): UTCTimestamp {
  return Math.floor(Date.parse(instante) / 1000) as UTCTimestamp
}

function emMilissegundos(tempo: Time): number | null {
  return typeof tempo === 'number' ? tempo * 1000 : null
}

// Rótulo das marcas do eixo: ano, mês, dia ou hora, conforme a biblioteca pede
export function marcaDoEixo(tempo: Time, tipo: TickMarkType): string {
  const ms = emMilissegundos(tempo)
  if (ms === null) return ''
  switch (tipo) {
    case TickMarkType.Year:
      return formatarAno(ms, FUSO_DO_GRAFICO)
    case TickMarkType.Month:
      return formatarMes(ms, FUSO_DO_GRAFICO)
    case TickMarkType.DayOfMonth:
      return formatarDiaEMes(ms, FUSO_DO_GRAFICO)
    case TickMarkType.Time:
    case TickMarkType.TimeWithSeconds:
      return formatarHorario(ms, FUSO_DO_GRAFICO)
  }
}

// Rótulo do ponto sob o cursor: a data, e a hora quando a série é por hora
export function rotuloDoPonto(tempo: Time, comHora: boolean): string {
  const ms = emMilissegundos(tempo)
  if (ms === null) return ''
  return comHora ? formatarDataEHora(ms, FUSO_DO_GRAFICO) : formatarDiaDoInstante(ms, FUSO_DO_GRAFICO)
}

// Pontos em ordem estritamente crescente de tempo, como a biblioteca exige (ela
// lança um erro se dois pontos tiverem o mesmo horário). Na volta do horário de
// verão, duas horas UTC caem no mesmo horário local: fica a mais recente.
export function emOrdemCrescente<T extends { readonly time: UTCTimestamp }>(pontos: readonly T[]): T[] {
  const ordenados = [...pontos].sort((a, b) => a.time - b.time)
  const resultado: T[] = []
  for (const ponto of ordenados) {
    if (resultado.at(-1)?.time === ponto.time) {
      resultado[resultado.length - 1] = ponto
    } else {
      resultado.push(ponto)
    }
  }
  return resultado
}
