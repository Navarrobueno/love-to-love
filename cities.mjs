import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Temporal } from '@js-temporal/polyfill'

// Padroniza a busca removendo acentos, convertendo para minúsculas e tratando vírgulas e hífens como espaços.
const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[,\s-]+/g, ' ').trim()
// O catálogo permanece em memória e é compartilhado pelas buscas deste processo.
let catalog
// Lê e descompacta o arquivo local apenas no primeiro acesso. Preserva a ordem de prioridade de build-cities.mjs.
function load() {
  if (catalog) return catalog
  const data = gunzipSync(readFileSync(new URL('./cities.json.gz', import.meta.url)))
  // Agrupa as cidades pelos dois primeiros caracteres da chave para reduzir a lista pesquisada.
  const index = new Map()
  // Mantém os dados geográficos completos por identificador para o cálculo do mapa celeste.
  const byId = new Map()
  for (const row of JSON.parse(data)) {
    const [id,label] = row
    const key = normalize(label)
    const prefix = key.slice(0,2)
    if (!index.has(prefix)) index.set(prefix, [])
    index.get(prefix).push({ id, label, key })
    byId.set(id,row)
  }
  catalog = { index, byId }
  return catalog
}

// Exige dois caracteres e procura cidades cujo rótulo normalizado começa com o texto digitado.
export function searchCities(query) {
  const q = normalize(query)
  if (q.length < 2) return []
  const cities = load().index.get(q.slice(0,2)) || []
  const matches = cities.filter(city => city.key.startsWith(q))
  // Prioriza nomes de cidade idênticos ao termo buscado e mantém a ordem do catálogo nos empates.
  matches.sort((a,b) => Number(normalize(b.label.split(',')[0]) === q) - Number(normalize(a.label.split(',')[0]) === q))
  // Envia ao seletor somente o identificador e o rótulo das dez primeiras opções.
  return matches.slice(0,10).map(({id,label}) => ({id,label}))
}

// Converte o horário local do namoro em coordenadas da cidade e diferença em horas para UTC naquela data.
export function skyLocation(cityId, date, time, previous) {
  // Preserva as coordenadas das páginas antigas que ainda não possuem uma cidade cadastrada.
  if (!cityId && previous && !previous.cityId) {
    const {latitude,longitude,offset} = previous
    return {latitude,longitude,offset}
  }
  const row = load().byId.get(cityId)
  if (!row) return null
  const [,cityLabel,latitude,longitude,timeZone] = row
  // Combina a data e a hora civil antes de aplicar as regras históricas do fuso da cidade.
  const local = Temporal.PlainDateTime.from(date + 'T' + time)
  // Em horários repetidos, Temporal escolhe a primeira ocorrência. A comparação seguinte rejeita horários inexistentes.
  const instant = local.toZonedDateTime(timeZone)
  if (!instant.toPlainDateTime().equals(local)) return null
  // Uma hora equivale a 3,6 trilhões de nanossegundos. A divisão também conserva fusos com frações de hora.
  return { cityId, cityLabel, latitude, longitude, offset: instant.offsetNanoseconds / 3.6e12 }
}
