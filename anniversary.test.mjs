import assert from 'node:assert/strict'
import test from 'node:test'
import { anniversary } from './src/anniversary.mjs'

// Confere separadamente o dia marcado no calendário e a data original exibida no pôster.
test('29 de fevereiro passa para dia 28 em ano comum e mantém a data original na legenda', () => {
  assert.deepEqual(anniversary('2024-02-29', 2026), {
    year: 2026, monthLabel: 'fevereiro', days: 28, firstDay: 0,
    day: 28, dateLabel: '29 de fevereiro de 2024'
  })
})

// Usa os anos 2000 e 2100 para exercitar a regra dos séculos divisíveis por 400.
test('o calendário gregoriano distingue séculos bissextos e comuns', () => {
  assert.equal(anniversary('2000-02-29', 2000).day, 29)
  assert.equal(anniversary('2000-02-29', 2100).day, 28)
  assert.equal(anniversary('2000-02-29', 2028).days, 29)
})

// As datas de referência cobrem meses de durações distintas e os dois extremos do ano.
test('o mês e os dias da semana seguem o ano alvo, inclusive na virada do ano', () => {
  for (const [date, days, firstDay] of [
    ['2020-01-01', 31, 4],
    ['2020-04-30', 30, 3],
    ['2020-12-31', 31, 2]
  ]) {
    const calendar = anniversary(date, 2026)
    assert.equal(calendar.days, days)
    assert.equal(calendar.firstDay, firstDay)
    assert.equal(calendar.day, Number(date.slice(-2)))
  }
})

// Garante que valores impossíveis sejam rejeitados antes de gerar o calendário.
test('datas e anos inválidos geram erro', () => {
  for (const date of ['2025-02-29', '2026-04-31', '2024-13-01', '01/02/2025', null]) {
    assert.throws(() => anniversary(date, 2026), RangeError)
  }
  for (const year of [NaN, '2026', 2026.5, 0]) {
    assert.throws(() => anniversary('2020-03-01', year), RangeError)
  }
})
