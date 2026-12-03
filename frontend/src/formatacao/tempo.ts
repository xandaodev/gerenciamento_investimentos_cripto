// Instantes da API (ISO 8601 em UTC, com "Z") mostrados no fuso de quem usa o
// app, em pt-BR. Ao contrário das datas sem hora (formatarData), aqui o Date é o
// certo: um instante é o mesmo momento em qualquer fuso, e quem lê quer a hora
// do próprio relógio. O fuso pode ser fixado (os testes usam o de São Paulo).

type Fuso = string | undefined

function formatador(opcoes: Intl.DateTimeFormatOptions, fuso: Fuso): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('pt-BR', { ...opcoes, timeZone: fuso })
}

// texto ISO da API ou milissegundos desde 1970
function dataDe(instante: string | number): Date {
  return new Date(instante)
}

// "14:32"
export function formatarHorario(instante: string | number, fuso?: Fuso): string {
  return formatador({ hour: '2-digit', minute: '2-digit' }, fuso).format(dataDe(instante))
}

// "02/12/2026"
export function formatarDiaDoInstante(instante: string | number, fuso?: Fuso): string {
  return formatador({ day: '2-digit', month: '2-digit', year: 'numeric' }, fuso).format(dataDe(instante))
}

// "02/12/2026 14:32"
export function formatarDataEHora(instante: string | number, fuso?: Fuso): string {
  return `${formatarDiaDoInstante(instante, fuso)} ${formatarHorario(instante, fuso)}`
}

// "02/12"
export function formatarDiaEMes(instante: string | number, fuso?: Fuso): string {
  return formatador({ day: '2-digit', month: '2-digit' }, fuso).format(dataDe(instante))
}

// "dez."
export function formatarMes(instante: string | number, fuso?: Fuso): string {
  return formatador({ month: 'short' }, fuso).format(dataDe(instante))
}

// "2026"
export function formatarAno(instante: string | number, fuso?: Fuso): string {
  return formatador({ year: 'numeric' }, fuso).format(dataDe(instante))
}
