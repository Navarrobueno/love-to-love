// O formatador usa a data civil de São Paulo mesmo quando o dispositivo está em outro fuso.
const saoPaulo = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: 'numeric', day: 'numeric'
})

// Retorna a data de nascimento mais recente permitida no cadastro, no formato AAAA-MM-DD.
export function latestBirthDate(now = new Date()) {
  const { year, month, day } = Object.fromEntries(
    saoPaulo.formatToParts(now).map(({ type, value }) => [type, Number(value)])
  )
  const birthYear = year - 16
  // Limita o dia ao fim do mês quando o ano de nascimento não tem 29 de fevereiro.
  const lastDay = new Date(Date.UTC(birthYear, month, 0)).getUTCDate()
  return new Date(Date.UTC(birthYear, month - 1, Math.min(day, lastDay))).toISOString().slice(0, 10)
}
