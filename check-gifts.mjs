import jsQR from 'jsqr'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { chromium } from 'playwright'
import { isolatedApp } from './isolated-app.mjs'

// Mede o recorte em mídia de impressão e confere a quantidade de folhas sem acionar uma impressora.
async function checkKeychain(page, width) {
  const field = page.locator('input[name=keychainWidth]')
  if (width === 35) assert.equal(await field.inputValue(), '35')
  else await field.fill(String(width))
  await page.evaluate(() => { window.print = () => {} })
  await page.locator('button[data-print=calendar]').click()
  await page.emulateMedia({media:'print'})
  const bounds = await page.locator('.gift-calendar .gift-preview img').boundingBox()
  assert.ok(Math.abs(bounds.width * 25.4 / 96 - width) < 0.1)
  assert.ok(Math.abs(bounds.height * 25.4 / 96 - width * 1485 / 1050) < 0.1)
  assert.ok(await page.locator('.gift-print').isHidden())
  const document = await page.pdf({preferCSSPageSize:true, printBackground:true})
  assert.equal(document.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1)
  // Libera a simulação para que o próximo PDF aplique o CSS de impressão automaticamente.
  await page.emulateMedia({media:null})
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
}

// A aplicação isolada atende os testes em uma porta local livre e usa tabelas temporárias.
const app = await isolatedApp()
const server = app.listen(0, '127.0.0.1')
await new Promise(resolve => server.once('listening', resolve))
const baseURL = 'http://127.0.0.1:' + server.address().port
let browser
try {
  // A primeira página do Edge mantém a sessão do titular durante a publicação e a edição.
  browser = await chromium.launch({ channel: 'msedge' })
  const p = await browser.newPage({ baseURL })
  p.setDefaultTimeout(8000)
  const errors = []
  // Guarda erros do navegador para que exceções assíncronas também invalidem o teste.
  p.on('pageerror', error => { errors.push(error); console.error(error) })
  const register = await p.request.post('/api/register', { data: {
    name: 'Marina Silva', partnerName: 'André Souza', email: 'brindes@example.org',
    password: 'Teste 123456', birthDate: '1995-02-01', partnerBirthDate: '1996-04-01',
    startDate: '2021-05-31'
  } })
  assert.equal(register.status(), 201)
  // O FormData reproduz o envio multipart da página com três arquivos JPEG sintéticos.
  const form = new FormData()
  for (const [key, value] of Object.entries({
    color: '#922455', phrase: 'Meu lugar favorito é ao seu lado.',
    playlistUrl: 'https://open.spotify.com/playlist/abc123', songUrl: 'https://example.org/song',
    time: '21:00', cityId: '3448439'
  })) form.set(key, value)
  for (const hue of [0, 90, 160]) {
    // Cada instância do Sharp muda o tom da ilustração para diferenciar as fotos sem usar dados pessoais.
    const photo = await sharp('public/sky.svg').modulate({ hue }).jpeg().toBuffer()
    form.append('photos', new Blob([photo], { type: 'image/jpeg' }), 'foto.jpg')
  }
  const save = await p.request.put('/api/page', { multipart: form })
  assert.equal(save.status(), 200, await save.text())
  await p.goto('/painel')
  await p.setViewportSize({width:375,height:830})
  // A edição em tela pequena verifica a busca de cidade e o horário aplicado quando o campo fica vazio.
  await p.getByRole('button', {name:'Editar página'}).click()
  await p.getByRole('combobox').fill('manaus')
  await p.getByRole('option').first().click()
  await p.locator('input[name=time]').fill('')
  await p.getByRole('button', {name:'Salvar alterações'}).click()
  await p.getByRole('tab',{name:'Brindes'}).waitFor()
  const updated = (await (await p.request.get('/api/me')).json()).page
  assert.match(updated.cityLabel, /^Manaus,/)
  assert.equal(updated.time, '21:00')
  assert.equal(updated.offset, -4)
  await p.getByRole('tab', { name: 'Brindes' }).click()
  const panel = p.locator('#panel-gifts')
  await p.waitForFunction(() => document.querySelectorAll('#panel-gifts img[src^="blob:"]').length >= 3)
  await panel.locator("img[src^=blob]").evaluateAll(list => Promise.all(list.map(i => i.decode())))
  for (const width of [1366, 375, 320]) {
    await p.setViewportSize({ width, height: 850 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow ' + width)
  }
  // O localizador acompanha as prévias geradas em memória, inclusive após a troca de foto.
  const previews = panel.locator('img[src^="blob:"]')
  for (const img of await previews.all()) {
    const width = await img.evaluate(i => i.naturalWidth)
    // O canvas auxiliar reduz a imagem antes de transferi-la do navegador para o processo de teste.
    const data = await img.evaluate(async i => {
      const canvas = document.createElement('canvas')
      canvas.width = 310
      canvas.height = Math.round(310 * i.naturalHeight / i.naturalWidth)
      canvas.getContext('2d').drawImage(i, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL().split(',')[1]
    })
    if (process.env.GIFT_PREVIEWS) await sharp(Buffer.from(data, 'base64')).toFile('gift-' + width + '.png')
  }
  const dimensions = await previews.evaluateAll(images => images.map(i => [i.naturalWidth, i.naturalHeight]))
  const background = await previews.nth(1).evaluate(image => {
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(image, 0, 0)
    return Array.from(ctx.getImageData(0, 0, 1, 1).data)
  })
  assert.deepEqual(background, [146,36,85,255])
  assert.deepEqual(dimensions, [[1080,1350],[1654,2339],[1050,1485]])
  // Recorta a área do QR Code no pôster em resolução original para simular a leitura.
  const qr = await previews.nth(1).evaluate(i => {
    const c = document.createElement('canvas')
    c.width = c.height = 360
    const ctx = c.getContext('2d')
    ctx.drawImage(i, 647, 1832, 360, 360, 0, 0, 360, 360)
    return c.toDataURL().split(',')[1]
  })
  const pixels = await sharp(Buffer.from(qr, 'base64')).ensureAlpha().raw().toBuffer()
  // O leitor recebe os pixels RGBA e deve recuperar o endereço público da própria página.
  const code = jsQR(new Uint8ClampedArray(pixels), 360, 360)
  assert.equal(code?.data, baseURL + '/amor/' + (await save.json()).page.slug)
  assert.equal((await p.request.get(code.data)).status(), 200)
  await p.evaluate(() => {
    // Simula o compartilhamento de um arquivo sem enviar fotos a aplicativos externos.
    Object.defineProperty(navigator, 'canShare', {configurable:true, value: () => true})
    Object.defineProperty(navigator, 'share', {value: async ({files}) => {window.shared = files[0].type}})
  })
  await panel.getByRole('button', {name:'Compartilhar foto'}).click()
  assert.equal(await p.evaluate(() => window.shared), 'image/png')
  const previous = await previews.first().getAttribute('src')
  await panel.getByRole('button', {name:'Usar foto 2'}).click()
  await panel.getByRole('button', {name:'Compartilhar foto'}).waitFor()
  assert.notEqual(await previews.first().getAttribute('src'), previous)
  await p.evaluate(() => {
    // Simula um dispositivo sem compartilhamento de arquivos para conferir o download alternativo.
    Object.defineProperty(navigator, 'canShare', {value: () => false})
  })
  for (const target of [panel.getByText('Compartilhar foto', {exact:true}).first(), panel.locator('a[download]').last()]) {
    const [file] = await Promise.all([p.waitForEvent('download'), target.click()])
    assert.match(file.suggestedFilename(), /love-to-love-.*\.png/)
    assert.equal(await file.failure(), null)
  }
  // O PDF segue o tamanho configurado no CSS e deve conter uma única folha.
  await checkKeychain(p, 35)
  const pdf = await p.pdf({preferCSSPageSize:true, printBackground:true})
  const pdfText = pdf.toString('latin1')
  assert.equal(pdfText.match(/\/Type\s*\/Page\b/g)?.length, 1)
  console.log(pdfText.match(/\/MediaBox\s*\[.*?\]/)?.[0])
  assert.deepEqual(errors, [])
  // Um novo contexto do navegador representa um visitante sem os cookies do titular.
  const visitor = await browser.newPage({baseURL, viewport:{width: 320, height: 750}})
  visitor.setDefaultTimeout(10000)
  visitor.on('pageerror', error => errors.push(error))
  await visitor.goto('/cadastro')
  const birth = visitor.locator('input[name=birthDate]')
  const limit = await birth.getAttribute('max')
  // Avança um dia a partir da data limite para testar a mensagem de idade mínima.
  const tomorrow = new Date(limit + 'T00:00:00Z')
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  await birth.fill(tomorrow.toISOString().slice(0,10))
  assert.equal(await birth.evaluate(i => i.checkValidity()), false)
  assert.match(await birth.evaluate(i => i.validationMessage), /16 anos/)
  await birth.fill(limit)
  assert.ok(await birth.evaluate(i => i.checkValidity()))
  assert.equal((await (await visitor.request.get('/api/me')).json()).user, null)
  // Abre o endereço decodificado e verifica os brindes sem oferecer controles de edição.
  await visitor.goto(code.data)
  await visitor.getByRole('link', {name:'Brindes'}).click()
  await visitor.getByRole('button', {name:'Imprimir A4'}).waitFor()
  assert.equal(await visitor.getByText('Editar página').count(), 0)
  await visitor.getByRole('button', {name:'Usar foto 3'}).click()
  await visitor.getByRole('button', {name:'Compartilhar foto'}).waitFor()
  const [download] = await Promise.all([
    visitor.waitForEvent('download'), visitor.locator('a[download]').last().click()
  ])
  assert.equal(await download.failure(), null)
  for (const width of [320, 1366]) {
    await visitor.setViewportSize({width, height:800})
    assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await checkKeychain(visitor, 28)
  const print = await visitor.pdf({preferCSSPageSize:true, printBackground:true})
  assert.equal(print.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1)
  // Confere o histórico do navegador e o acesso direto à aba após recarregar a página.
  await visitor.goBack()
  await visitor.locator('.timer').waitFor()
  await visitor.goto(code.data + '#brindes')
  await visitor.reload()
  await visitor.getByRole('button', {name:'Imprimir A4'}).waitFor()
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  server.close()
  await app.locals.close()
}




