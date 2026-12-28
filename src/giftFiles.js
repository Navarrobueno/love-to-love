import React, { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { QRCodeCanvas } from 'qrcode.react'
import { anniversary } from './anniversary.mjs'
import { drawGift } from './giftArt'

// Dimensões em pixels de cada arquivo, na ordem largura e altura.
const sizes = { photo: [1080, 1350], print: [1654, 2339], calendar: [1050, 1485] }
// O WeakMap compartilha os recursos dos três brindes sem manter páginas descartadas em memória.
const albums = new WeakMap()

// Busca a imagem atual, aguarda a decodificação e libera a URL temporária do arquivo.
async function image(url) {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Não foi possível carregar a imagem.')
  // O elemento de imagem alimenta o canvas sem precisar aparecer no documento.
  const img = new Image()
  img.src = URL.createObjectURL(await response.blob())
  try {
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(img.src)
  }
}

// Carrega fotos, marca e fontes em paralelo. Uma falha libera o cache para uma nova tentativa.
function album(page) {
  if (!albums.has(page)) {
    const pending = Promise.all([
      Promise.all(page.photos.map(image)), image('/mark.svg'),
      document.fonts.load('450 48px Fraunces'), document.fonts.load('600 36px "DM Sans"')
    ])
    albums.set(page, pending)
    pending.catch(() => albums.delete(page))
  }
  return albums.get(page)
}

// Read the same QR component used by the dashboard after its drawing effect runs.
// Entrega o canvas ao chamador após o componente do painel desenhar o QR Code.
function PrintQR({ url, ready }) {
  const ref = useRef(null)
  useEffect(() => { ready(ref.current) }, [ready])
  return React.createElement(QRCodeCanvas, {
    ref, value: url, size: 420, marginSize: 4, level: 'M'
  })
}

// Gera o QR Code do link público em uma raiz React temporária fora da tela.
async function printCode(slug) {
  const root = createRoot(document.createElement('div'))
  try {
    // O await mantém a raiz montada até o efeito de PrintQR devolver o canvas.
    return await new Promise(ready => {
      root.render(React.createElement(PrintQR, { url: location.origin + '/amor/' + slug, ready }))
    })
  } finally {
    root.unmount()
  }
}

// Combina o álbum e as datas do casal em um canvas pronto para exportação em PNG.
export async function renderGift(type, page, index) {
  const [photos, mark] = await album(page)
  const qr = type === 'print' ? await printCode(page.slug) : null
  const canvas = document.createElement('canvas')
  const [width, height] = sizes[type]
  canvas.width = width
  canvas.height = height
  // O contexto 2D desenha no tamanho final do arquivo, independentemente do tamanho da prévia.
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Não foi possível criar a imagem neste dispositivo.')
  drawGift(ctx, type, {
    ...page, ...anniversary(page.startDate, new Date().getFullYear()),
    photos, index, mark, qr
  })
  return canvas
}
