import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

// GeoNames cities500.txt and admin1CodesASCII.txt (renamed regions.txt).
// Lê cada arquivo GeoNames da pasta indicada pelo primeiro argumento da linha de comando.
const rows = file => readFileSync(join(process.argv[2],file),'utf8').trimEnd().split('\n')
// Associa cada código de país e subdivisão administrativa ao nome da região nas duas primeiras colunas.
const regions = new Map(rows('regions.txt').map(line => line.split('\t').slice(0,2)))
// Usa os nomes de países em português do Brasil fornecidos pelo ambiente de execução.
const countries = new Intl.DisplayNames(['pt-BR'],{type:'region'})
// Reúne dados de exibição, coordenadas e fuso. População e país são campos temporários de ordenação.
const cities = []
// Seleciona as colunas de cities500.txt e descarta registros sem país ou fuso.
for (const line of rows('cities500.txt')) {
  const [id,name,,,lat,lon,,,country,,state,,,,pop,,,zone] = line.split('\t')
  if (!zone || !country) continue
  const region = regions.get(country + '.' + state) || state
  // Monta o rótulo exibido no seletor, omitindo componentes vazios.
  const label = [name,region,countries.of(country)].filter(Boolean).join(', ')
  cities.push([id,label,+lat,+lon,zone,+pop,country])
}
// Prioriza o Brasil e ordena por população decrescente dentro de cada grupo. A busca conserva essa prioridade nos empates.
cities.sort((a,b) => Number(b[6]==='BR')-Number(a[6]==='BR') || b[5]-a[5])
// Exibe o total e o registro de São Paulo para conferência após a geração.
console.log(cities.length,cities.find(c=>c[0]==='3448439'))
// Compacta as cinco colunas lidas por cities.mjs e substitui o catálogo na pasta atual.
writeFileSync('cities.json.gz',gzipSync(JSON.stringify(cities.map(c => c.slice(0,5)))))
