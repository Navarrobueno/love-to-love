import test from 'node:test'
import assert from 'node:assert/strict'
import { searchCities, skyLocation } from './cities.mjs'

// Compara os fusos antes e depois do fim do horário de verão e testa um horário local inexistente.
test('busca sem acentos e fuso histórico de São Paulo', () => {
  const [city] = searchCities('sao paulo')
  assert.equal(city.id, '3448439')
  assert.equal(skyLocation(city.id, '2018-12-01', '21:00').offset, -2)
  assert.equal(skyLocation(city.id, '2024-12-01', '21:00').offset, -3)
  assert.equal(skyLocation(city.id, '2018-11-04', '00:30'), null)
})
// Simula uma edição sem seleção de cidade em uma página anterior à busca automática.
test('preserva coordenadas de páginas antigas', () => {
  const previous = {latitude: -10, longitude: -46, offset: -3}
  assert.deepEqual(skyLocation('', '2018-02-03', '18:00', previous), previous)
})
