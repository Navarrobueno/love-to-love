const {writeFileSync}=require('node:fs')
// Obtém as feições GeoJSON do catálogo local do d3-celestial indicado pelo nome do conjunto.
const catalog=name=>require('d3-celestial/data/'+name+'.json').features
// Gera o arquivo usado pelo mapa celeste no navegador. Executar este script substitui src/catalog.json.
writeFileSync('src/catalog.json', JSON.stringify({
 // Filtra estrelas com magnitude aparente menor que 5,6 e guarda as duas coordenadas seguidas da magnitude.
 stars:catalog('stars.6').filter(s=>s.properties.mag<5.6).map(s=>[...s.geometry.coordinates,s.properties.mag]),
 // Reúne as linhas das constelações em uma única lista de sequências de coordenadas.
 lines:catalog('constellations.lines').flatMap(s=>s.geometry.coordinates)
}))
