import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { isolatedApp } from './isolated-app.mjs'
import { latestBirthDate } from './src/age.mjs'

const user = {
  name: 'Ana Silva', email: 'ana@example.com', birthDate: '1996-08-14',
  partnerName: 'Bia Oliveira', partnerBirthDate: '1997-12-24',
  password: 'Senha de exemplo', startDate: '2020-02-29'
}

// Inicia a API isolada em uma porta livre e devolve um cliente HTTP para o teste.
async function fixture(t) {
  const app = await isolatedApp()
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  // Libera o servidor e o esquema temporário mesmo quando uma asserção falha.
  t.after(async () => {
    server.close()
    await app.locals.close()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  // Escolhe GET, POST ou PUT conforme o corpo e repassa o cookie da sessão testada.
  return async (path, body, cookie = '', headers = {}) => {
    const upload = body instanceof FormData
    return fetch(base + path, {
      method: upload ? 'PUT' : body ? 'POST' : 'GET',
      body: upload ? body : JSON.stringify(body),
      headers: upload ? { cookie } : { cookie, 'Content-Type': 'application/json', ...headers }
    })
  }
}

// Confere os atributos do cookie e extrai o par nome e valor usado nas próximas chamadas.
function session(response) {
  const cookie = response.headers.get('set-cookie')
  assert.match(cookie, /HttpOnly/)
  assert.match(cookie, /SameSite=Lax/)
  return cookie.split(';')[0]
}

// Os instantes em UTC cobrem a virada do dia em São Paulo e anos com fevereiro de durações diferentes.
test('o limite de idade muda à meia-noite em São Paulo', () => {
  assert.equal(latestBirthDate(new Date('2026-01-01T02:59:59Z')), '2009-12-31')
  assert.equal(latestBirthDate(new Date('2026-01-01T03:00:00Z')), '2010-01-01')
  assert.equal(latestBirthDate(new Date('2024-02-29T12:00:00Z')), '2008-02-29')
  assert.equal(latestBirthDate(new Date('2116-02-29T12:00:00Z')), '2100-02-28')
})

// Compara o dia exato do aniversário com o cadastro de quem ainda precisa esperar um dia.
test('só o titular precisa ter 16 anos completos no dia do cadastro', async t => {
  const req = await fixture(t)
  const limit = latestBirthDate()
  const next = new Date(limit + 'T00:00:00Z')
  next.setUTCDate(next.getUTCDate() + 1)
  const younger = next.toISOString().slice(0, 10)
  const data = { ...user, partnerBirthDate: younger, startDate: new Date().toISOString().slice(0, 10) }
  const rejected = await req('/api/register', { ...data, birthDate: younger })
  assert.equal(rejected.status, 400)
  assert.match((await rejected.json()).error, /16 anos/)
  assert.equal((await req('/api/register', { ...data, birthDate: limit })).status, 201)
})

// Exercita o ciclo de autenticação e verifica se a sessão anterior deixa de valer após sair.
test('cadastro, validação, sessão, login e logout', async t => {
  const req = await fixture(t)
  assert.equal((await req('/api/register', user, '', { origin: 'https://example.org' })).status, 403)
  assert.equal((await req('/api/register', { ...user, startDate: '2021-02-29' })).status, 400)
  const response = await req('/api/register', user)
  assert.equal(response.status, 201)
  const cookie = session(response)
  const { password, ...profile } = user
  assert.deepEqual(await response.json(), { user: profile, page: null })
  assert.equal((await req('/api/register', { ...user, email: user.email.toUpperCase() })).status, 409)
  assert.deepEqual((await (await req('/api/me', undefined, cookie)).json()).user, profile)
  assert.equal((await req('/api/logout', {}, cookie)).status, 200)
  assert.equal((await (await req('/api/me', undefined, cookie)).json()).user, null)
  assert.equal((await req('/api/login', { ...user, password: 'outra senha' })).status, 401)
  const login = await req('/api/login', { email: user.email, password })
  assert.equal(login.status, 200)
  assert.notEqual(session(login), cookie)
})

// Publica com imagens artificiais e confere quais dados e metadados ficam disponíveis pelo link.
test('publicação, fotos, privacidade e edição', async t => {
  const req = await fixture(t)
  const cookie = session(await req('/api/register', user))
  // O Sharp cria um JPEG com metadados para testar se o servidor os remove.
  const photo = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'red' } })
    .jpeg().withMetadata().toBuffer()
  // Monta um formulário multipart com campos substituíveis e a quantidade de fotos pedida pelo cenário.
  function form(count = 0, overrides = {}, file = photo) {
    const data = new FormData()
    const values = {
      color: '#b801a6', phrase: 'Sempre nós', playlistUrl: 'https://open.spotify.com/playlist/abc123',
      songUrl: 'https://open.spotify.com/track/abc123', cityId: '3448439', time: '', ...overrides
    }
    for (const [key, value] of Object.entries(values)) data.set(key, value)
    for (let i = 0; i < count; i++) data.append('photos', new Blob([file], { type: 'image/jpeg' }), 'foto.jpg')
    return data
  }
  // Envia o formulário usando a sessão do titular da página.
  const save = data => req('/api/page', data, cookie)
  assert.equal((await req('/api/page', form())).status, 401)
  assert.equal((await save(form(2))).status, 400)
  assert.equal((await save(form(4))).status, 400)
  assert.equal((await save(form(1, {}, Buffer.alloc(8 * 1024 * 1024 + 1)))).status, 400)
  assert.equal((await save(form(3, {}, 'JPEG inválido'))).status, 400)
  assert.equal((await save(form(3, { songUrl: 'javascript:alert(1)' }))).status, 400)
  assert.equal((await save(form(3, { playlistUrl: 'https://example.org' }))).status, 400)
  const response = await save(form(3))
  assert.equal(response.status, 200)
  const { page } = await response.json()
  const path = '/api/public/' + page.slug
  assert.deepEqual(await (await req(path)).json(), { page })
  assert.equal(page.name, 'Ana')
  assert.equal(page.partnerName, 'Bia')
  assert.equal(page.latitude, -23.5475)
  assert.equal(page.time, '21:00')
  assert.equal(page.offset, -3)
  assert.equal((await save(form(0, { cityId: 'invalid' }))).status, 400)
  assert.equal(page.photos.length, 3)
  for (const key of ['email', 'password', 'birthDate', 'partnerBirthDate']) assert.ok(!(key in page))
  for (const url of page.photos) {
    const result = await req(url)
    assert.equal(result.headers.get('content-type'), 'image/webp')
    assert.equal((await sharp(Buffer.from(await result.arrayBuffer())).metadata()).exif, undefined)
  }
  const edited = await save(form(0, { phrase: 'Te amo' }))
  assert.deepEqual(await edited.json(), { page: { ...page, phrase: 'Te amo' } })
  const other = session(await req('/api/register', { ...user, email: 'bia@example.com' }))
  assert.equal((await req('/api/page', form(0, { slug: page.slug }), other)).status, 400)
  assert.deepEqual(await (await req(path)).json(), { page: { ...page, phrase: 'Te amo' } })
  assert.equal((await req('/api/public/desconhecido')).status, 404)
})

