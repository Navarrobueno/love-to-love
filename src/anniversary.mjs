// Os dois formatadores usam UTC para preservar o dia informado em qualquer fuso.
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' })
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' })

// Calcula a grade do mês no ano escolhido e mantém a data original na legenda do pôster.
export function anniversary(startDate, year) {
  if (typeof startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
    throw new RangeError('Use o formato AAAA-MM-DD para a data de início.')
  }
  // A conversão de volta para texto permite detectar datas que o JavaScript normalizou para outro mês.
  const original = new Date(startDate + 'T00:00:00Z')
  if (!Number.isFinite(original.getTime()) || original.toISOString().slice(0, 10) !== startDate) {
    throw new RangeError('Data de início inválida.')
  }
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new RangeError('Ano inválido.')
  }

  const month = original.getUTCMonth()
  // A cópia percorre o mês sem alterar a data original. O domingo ocupa a coluna zero.
  const calendar = new Date(original)
  calendar.setUTCFullYear(year, month, 1)
  const firstDay = calendar.getUTCDay()
  // O dia zero do mês seguinte corresponde ao último dia do mês desejado.
  calendar.setUTCMonth(month + 1, 0)
  const days = calendar.getUTCDate()

  return {
    year,
    monthLabel: monthFormat.format(original),
    days,
    firstDay,
    day: Math.min(original.getUTCDate(), days),
    dateLabel: dateFormat.format(original)
  }
}
