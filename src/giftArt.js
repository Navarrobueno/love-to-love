// A paleta e os modelos de fonte são compartilhados pelos três formatos de imagem.
const ink = '#3c202c'
const wine = '#8b253f'
const serif = '450 SIZEpx Fraunces, Georgia, serif'
const sans = '600 SIZEpx "DM Sans", sans-serif'

// Desenha uma linha de texto nas coordenadas indicadas, aplicando tamanho, fonte e cor.
function label(ctx, value, x, y, size, color = ink, font = serif) {
  ctx.font = font.replace('SIZE', size)
  ctx.fillStyle = color
  ctx.fillText(value, x, y)
}

// Preserve grapheme clusters when a word is wider than the printable area.
// Mede as palavras com a fonte atual e distribui o texto em linhas de largura limitada.
function linesFor(ctx, value, width) {
  const lines = []
  let line = ''
  for (const word of value.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word
    if (ctx.measureText(next).width <= width) {
      line = next
      continue
    }
    if (line) lines.push(line)
    line = word
    if (ctx.measureText(word).width > width) {
      // Quando disponível, o segmentador mantém juntos os símbolos que formam um único caractere visual.
      const parts = typeof Intl.Segmenter === 'function'
        ? Array.from(new Intl.Segmenter('pt-BR').segment(word), part => part.segment)
        : Array.from(word)
      line = ''
      for (const part of parts) {
        if (line && ctx.measureText(line + part).width > width) {
          lines.push(line)
          line = ''
        }
        line += part
      }
    }
  }
  if (line) lines.push(line)
  return lines
}

// Reduz a fonte até o bloco caber na área reservada e centraliza as linhas em torno de y.
function centeredText(ctx, value, y, width, height, maxSize, color = ink) {
  const x = ctx.canvas.width / 2
  for (let size = maxSize; size >= 2; size -= 2) {
    ctx.font = serif.replace('SIZE', size)
    const lines = linesFor(ctx, value, width)
    const spacing = size * 1.29
    if (spacing * lines.length > height) continue
    lines.forEach((line, i) => {
      label(ctx, line, x, y + (i - (lines.length - 1) / 2) * spacing, size, color)
    })
    return
  }
}

// Preenche a moldura com um recorte central da foto, mantendo a proporção original.
function photo(ctx, image, x, y, w, h) {
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  const scale = Math.max(w / iw, h / ih)
  const dw = iw * scale
  const dh = ih * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  ctx.restore()
}

// Desenha duas linhas separadas por uma estrela de quatro pontas.
function divider(ctx, x, y, width, color) {
  ctx.fillStyle = color
  ctx.fillRect(x - width / 2, y, width / 2 - 36, 2)
  ctx.fillRect(x + 36, y, width / 2 - 36, 2)
  ctx.beginPath()
  ctx.moveTo(x, y - 21)
  ctx.quadraticCurveTo(x + 2, y - 2, x + 16, y)
  ctx.quadraticCurveTo(x + 2, y + 2, x, y + 21)
  ctx.quadraticCurveTo(x - 2, y + 2, x - 16, y)
  ctx.quadraticCurveTo(x - 2, y - 2, x, y - 21)
  ctx.fill()
}

// Monta a imagem para redes sociais com a foto escolhida e a assinatura centralizada.
function portrait(ctx, data) {
  photo(ctx, data.photos[data.index], 54, 54, 972, 1080)
  ctx.font = serif.replace('SIZE', 54)
  const width = ctx.measureText('Love to Love').width
  const left = (1080 - width - 86) / 2
  ctx.drawImage(data.mark, left, 1206, 72, 72)
  label(ctx, 'Love to Love', left + 86 + width / 2, 1245, 54, wine)
}

// Converte o fundo sRGB para luminância linear e escolhe uma tinta com contraste de pelo menos 4,5:1.
function posterInk(color) {
  const [r, g, b] = color.slice(1).match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (light < 0.18) return '#ffffff'
  return light < 0.3 ? '#000000' : ink
}

// Desenha um ramo curvo com folhas e flores de cinco pétalas ao lado do QR Code.
function branch(ctx) {
  ctx.beginPath()
  ctx.moveTo(541, 2210)
  ctx.bezierCurveTo(328, 2173, 195, 2112, 166, 1896)
  ctx.moveTo(285, 2120)
  ctx.quadraticCurveTo(253, 2040, 290, 1940)
  ctx.moveTo(423, 2184)
  ctx.quadraticCurveTo(370, 2080, 428, 2013)
  ctx.stroke()
  const leaf = new Path2D('M0 0 Q-29 -45 0 -93 Q30 -41 0 0')
  for (const [x, y, angle] of [[196,2008,-.84],[207,2030,.21],[270,2035,.92],
    [325,2146,.28],[372,2167,-1.72],[400,2130,1.03],[480,2198,-.62],[458,2193,-1.92]]) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.fill(leaf)
    ctx.restore()
  }
  for (const [x, y, size] of [[166,1896,24],[290,1940,36],[428,2013,30]]) {
    ctx.save()
    ctx.translate(x, y)
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.ellipse(0, -size, size * .51, size * .72, 0, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.rotate(2 * Math.PI / 5)
    }
    ctx.beginPath()
    ctx.arc(0, 0, size * .19, 0, 2 * Math.PI)
    ctx.fill()
    ctx.restore()
  }
}

// Espelha as flores e as estrelas nas margens, deixando o centro livre para o texto.
function posterFrame(ctx, color) {
  ctx.save()
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.lineWidth = 3
  ctx.globalAlpha = .5
  ctx.beginPath()
  ctx.roundRect(62, 62, 1530, 2215, 104)
  ctx.stroke()
  ctx.globalAlpha = .86
  ctx.fill(new Path2D('M817 88 A38 38 0 1 0 864 133 A34 34 0 0 1 817 88'))
  const star = new Path2D('M0 -27 Q2 -2 20 0 Q2 2 0 27 Q-2 2 -20 0 Q-2 -2 0 -27')
  for (let side = 0; side < 2; side++) {
    ctx.globalAlpha = .72
    branch(ctx)
    for (const [x, y, scale] of [[140,201,.95],[191,142,.54],[300,160,.45],[156,371,.51],
      [295,438,1.2],[367,406,.58],[714,124,.64],[639,124,.34],[210,1241,.66],
      [131,1310,.38],[112,1699,.5],[452,1872,.65],[528,1916,.42],[565,2092,.85]]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.fill(star)
      ctx.restore()
    }
    ctx.translate(1654, 0)
    ctx.scale(-1, 1)
  }
  ctx.restore()
}

// Posiciona nomes, data, três fotos, dedicatória e QR Code nas proporções de uma folha A4.
function poster(ctx, data) {
  const background = data.color || wine
  const color = posterInk(background)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 1654, 2339)
  posterFrame(ctx, color)
  centeredText(ctx, data.name + ' & ' + data.partnerName, 285, 1200, 226, 112, color)
  label(ctx, 'Juntos desde ' + data.dateLabel, 827, 452, 38, color, sans)
  data.photos.forEach((image, i) => {
    const x = 110 + i * 486
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(x - 6, 540, 474, 620)
    photo(ctx, image, x, 546, 462, 608)
  })
  divider(ctx, 827, 1240, 350, color)
  centeredText(ctx, '“' + data.phrase + '”', 1556, 1350, 520, 68, color)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(667, 1852, 320, 320)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(data.qr, 675, 1860, 304, 304)
  label(ctx, 'Nossa história', 827, 2214, 34, color, sans)
}

// Traça o coração que serve de fundo para o número do dia do aniversário.
function heart(ctx, x, y) {
  ctx.fillStyle = wine
  ctx.beginPath()
  ctx.moveTo(x, y - 25)
  ctx.bezierCurveTo(x - 29, y - 60, x - 80, y - 15, x, y + 41)
  ctx.bezierCurveTo(x + 80, y - 15, x + 29, y - 60, x, y - 25)
  ctx.fill()
}

// Distribui os dias pelas semanas do mês e destaca a data do casal na grade abaixo da foto.
function calendar(ctx, data) {
  // A 30 pixels por milímetro, a borda branca protege a arte em um corte de 35 × 49,5 mm.
  photo(ctx, data.photos[data.index], 90, 90, 870, 424)
  const month = data.monthLabel[0].toUpperCase() + data.monthLabel.slice(1)
  label(ctx, month + ' ' + data.year, 525, 599, 83)
  divider(ctx, 525, 672, 868, wine)
  const columns = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
  columns.forEach((name, i) => label(ctx, name, 156 + i * 123, 744, 52, wine, sans))
  const rows = Math.ceil((data.firstDay + data.days) / 7)
  const rowHeight = 606 / rows
  for (let day = 1; day <= data.days; day++) {
    const cell = data.firstDay + day - 1
    const x = 156 + cell % 7 * 123
    const y = 784 + (Math.floor(cell / 7) + 0.5) * rowHeight
    const anniversary = day === data.day
    if (anniversary) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(1.31, 1.22)
      heart(ctx, 0, 0)
      ctx.restore()
    }
    label(ctx, String(day), x, anniversary ? y - 6 : y, anniversary ? 46 : 61,
      anniversary ? '#ffffff' : ink, sans)
  }
}

// Seleciona o desenho pelo tipo de brinde e restaura o estado do contexto gráfico mesmo em caso de erro.
export function drawGift(ctx, type, data) {
  ctx.save()
  try {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    if (type === 'photo') portrait(ctx, data)
    else if (type === 'print') poster(ctx, data)
    else if (type === 'calendar') calendar(ctx, data)
    else throw new Error('Formato de brinde desconhecido.')
  } finally {
    ctx.restore()
  }
}
