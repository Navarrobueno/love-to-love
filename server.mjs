import { searchCities, skyLocation } from './cities.mjs'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { loadEnvFile } from 'node:process'
import { Pool } from 'pg'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import express from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { latestBirthDate } from './src/age.mjs'

// Resolve os arquivos do projeto a partir deste módulo, mesmo se o processo iniciar em outra pasta.
const root = dirname(fileURLToPath(import.meta.url))
// Lê as variáveis locais antes de criar o pool de conexões ou consultar COOKIE_SECURE.
const envFile = join(root, '.env')
if (existsSync(envFile)) loadEnvFile(envFile)
// Converte scrypt em uma função assíncrona que deriva o hash da senha usando o salt da conta.
const derive = promisify(scrypt)
// Gera valores aleatórios independentes para salts, identificadores públicos e segredos de sessão.
const token = () => randomBytes(24).toString('base64url')
// Calcula a chave de busca da sessão para que o banco guarde apenas o hash do segredo.
const digest = value => createHash('sha256').update(value).digest('hex')
// O cookie e o registro da sessão expiram em 30 dias. A duração é expressa em milissegundos.
const sessionAge = 30 * 86400_000

// Representa uma falha prevista cuja mensagem pode ser enviada ao cliente.
class HttpError extends Error {
  // Associa o código de resposta HTTP à mensagem de erro.
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

// Interrompe o processamento se a condição falhar. Por padrão, sinaliza dados inválidos.
function check(condition, message, status = 400) {
  if (!condition) throw new HttpError(status, message)
}

// Valida texto obrigatório, remove espaços das pontas e rejeita o caractere nulo, incompatível com PostgreSQL.
function field(value, label, max) {
  check(typeof value === 'string' && !value.includes('\0') && value.trim() && value.trim().length <= max,
    `Preencha ${label} com até ${max} caracteres.`)
  return value.trim()
}

// Confere a data no calendário UTC, inclusive dias inexistentes que Date ajustaria para o mês seguinte.
function date(value, label) {
  check(typeof value === 'string', `Revise ${label}.`)
  const parsed = new Date(value + 'T00:00:00Z')
  check(/^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value &&
    parsed <= Date.now() && value >= '1900-01-01', `Revise ${label}.`)
  return value
}

// Normaliza o e-mail e valida o tamanho da senha sem remover espaços dela.
function credentials(body) {
  const email = field(body.email, 'o e-mail', 254).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'E-mail inválido.')
  const { password } = body
  check(typeof password === 'string' && password.length >= 8 && password.length <= 128,
    'Use uma senha de 8 a 128 caracteres.')
  return { email, password }
}

// Monta o perfil privado. A regra dos 16 anos vale só para o titular e considera o horário de São Paulo.
function profile(body) {
  const name = field(body.name, 'seu nome', 120)
  const partnerName = field(body.partnerName, 'o nome do seu amor', 120)
  const birthDate = date(body.birthDate, 'sua data de nascimento')
  check(birthDate <= latestBirthDate(), 'Você precisa ter pelo menos 16 anos para criar uma conta.')
  const partnerBirthDate = date(body.partnerBirthDate, 'a outra data de nascimento')
  const startDate = date(body.startDate, 'a data de início do namoro')
  check(startDate >= birthDate && startDate >= partnerBirthDate,
    'O namoro não pode começar antes do nascimento de vocês.')
  return { name, partnerName, birthDate, partnerBirthDate, startDate }
}

// Aceita links HTTPS sem credenciais embutidas e devolve o objeto URL para as validações de cada campo.
function link(value, label) {
  const input = field(value, label, 2048)
  const url = URL.parse(input)
  check(url?.protocol === 'https:' && !url.username && !url.password,
    `Use um endereço HTTPS válido para ${label}.`)
  return url
}

// Monta os dados públicos. Usa 21h quando o casal omite o horário e obtém o fuso da cidade na data do namoro.
function customization(body, account) {
  const { color } = body
  const time = body.time || '21:00'
  check(typeof color === 'string' && /^#[\da-f]{6}$/i.test(color), 'Escolha uma cor válida.')
  check(typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time), 'Horário inválido.')
  const location = skyLocation(body.cityId, account.profile.startDate, time, account.page)
  check(location, 'Selecione uma cidade da lista e confira se o horário existe nessa data.')
  const playlist = link(body.playlistUrl, 'a playlist')
  check(playlist.host === 'open.spotify.com' && /^\/(intl-[\w-]+\/)?playlist\/[\da-z]+\/?$/i.test(playlist.pathname),
    'Use o link da playlist em open.spotify.com.')
  return {
    color, time,
    phrase: field(body.phrase, 'a frase', 500),
    playlistUrl: playlist.href,
    songUrl: link(body.songUrl, 'a música').href,
    ...location
  }
}

// Configura o Multer para ler até três fotos em memória, com limite de 8 MiB por arquivo.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 3, fields: 12, fieldSize: 4096 }
}).array('photos', 3)

// Valida a imagem estática, corrige a orientação e converte para WebP com até 1920 pixels em cada eixo.
async function normalizePhoto({ buffer }) {
  try {
    // Cada foto recebe uma instância do Sharp com limite de 40 milhões de pixels na entrada.
    const image = sharp(buffer, { limitInputPixels: 40_000_000 })
    const metadata = await image.metadata()
    if (['jpeg', 'png', 'webp'].includes(metadata.format) && !(metadata.pages > 1)) {
      // Reencode only pixels so GPS and other private EXIF fields never go public.
      return await image.rotate().resize(1920, 1920, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 86 }).toBuffer()
    }
  } catch {
    // Corrupt and oversized images share the same validation message.
  }
  throw new HttpError(400, 'Envie fotos JPEG, PNG ou WebP válidas de até 40 megapixels.')
}

// Monta a página pública com os primeiros nomes, sem incluir e-mail nem datas de nascimento.
function pageOf(account) {
  if (!account?.page) return null
  const { name, partnerName, startDate } = account.profile
  const { slug } = account
  return {
    slug, startDate, name: name.split(/\s/)[0], partnerName: partnerName.split(/\s/)[0],
    ...account.page,
    // Gera uma URL por posição para que o navegador carregue as imagens separadamente.
    photos: [0, 1, 2].map(index => `/api/public/${slug}/photos/${index}`)
  }
}

// Monta a resposta privada do painel. Sem uma sessão válida, os dois campos ficam nulos.
function accountView(account) {
  return {
    user: account ? { email: account.email, ...account.profile } : null,
    page: pageOf(account)
  }
}

// Executa o trabalho na mesma conexão até confirmar ou desfazer as alterações. Depois devolve a conexão ao pool.
async function transaction(pool, work) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

// Cria o servidor Express sem abrir uma porta. Aceita um pool externo para testes ou usa as variáveis PG* do ambiente.
export async function createApp({ pool = new Pool(), secure = process.env.COOKIE_SECURE === 'true' } = {}) {
  // Registra falhas das conexões ociosas que o pool comunica fora das consultas.
  pool.on('error', error => console.error('PostgreSQL:', error.message))
  // Prepara as tabelas de contas, sessões e fotos e o índice usado na limpeza das sessões expiradas.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email TEXT UNIQUE NOT NULL,
      salt TEXT NOT NULL, password_hash BYTEA NOT NULL,
      profile JSONB NOT NULL, slug TEXT UNIQUE NOT NULL, page JSONB
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires TIMESTAMPTZ NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires);
    CREATE TABLE IF NOT EXISTS photos (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 2), image BYTEA NOT NULL,
      PRIMARY KEY (user_id, position)
    );
  `)
  // A instância Express atende a API e os arquivos da interface no mesmo endereço.
  const app = express()
  // Permite encerrar todas as conexões ao desmontar a aplicação, inclusive em testes.
  app.locals.close = () => pool.end()
  app.disable('x-powered-by')
  // Evita enviar a URL de origem, impede a detecção automática do tipo de conteúdo e bloqueia o uso em frames.
  app.use((req, res, next) => {
    res.set('Referrer-Policy', 'no-referrer')
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('X-Frame-Options', 'DENY')
    next()
  })
  // Agrupa as rotas da API para que os erros em JSON e as regras de cache fiquem restritos a /api.
  const api = express.Router()
  app.use('/api', api)
  // Orienta o navegador a descartar as respostas e restringe a inclusão dos recursos em outras origens.
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.set('Cross-Origin-Resource-Policy', 'same-origin')
    // Em operações de escrita, compara o host de Origin com o host da requisição quando Origin está presente.
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin) {
      check(URL.parse(req.headers.origin)?.host === req.headers.host,
        'Origem da solicitação inválida.', 403)
    }
    // Extrai apenas o identificador no formato emitido pelo servidor e conserva seu hash na requisição.
    const cookie = req.headers.cookie?.match(/(?:^|;\s*)love_session=([\w-]{32})(?:;|$)/)
    if (cookie) req.sessionHash = digest(cookie[1])
    next()
  })
  // Limita os corpos JSON. Os formulários com fotos passam pelo Multer na rota de publicação.
  api.use(express.json({ limit: '16kb' }))

  // Busca a conta da sessão ativa sem selecionar o hash da senha. Retorna undefined para visitantes.
  async function current(req) {
    if (!req.sessionHash) return
    const { rows } = await pool.query(`SELECT users.id, email, profile, slug, page
      FROM users JOIN sessions ON users.id = sessions.user_id
      WHERE hash = $1 AND expires > NOW()`, [req.sessionHash])
    return rows[0]
  }

  // Remove a sessão anterior e as vencidas. Com um usuário informado, grava uma nova sessão e devolve seu segredo.
  async function session(client, req, userId) {
    await client.query('DELETE FROM sessions WHERE hash = $1 OR expires <= NOW()', [req.sessionHash])
    if (!userId) return
    const secret = token()
    await client.query('INSERT INTO sessions (hash, user_id, expires) VALUES ($1, $2, $3)',
      [digest(secret), userId, new Date(Date.now() + sessionAge)])
    return secret
  }

  // Grava ou apaga o cookie HttpOnly. Em um proxy que termina o HTTPS, COOKIE_SECURE=true ativa a marca Secure.
  function setCookie(req, res, secret) {
    const options = { httpOnly: true, sameSite: 'lax', secure: secure || req.secure, path: '/' }
    if (!secret) return res.clearCookie('love_session', options)
    res.cookie('love_session', secret, { ...options, maxAge: sessionAge })
  }

  // Cada processo mantém seu próprio contador por IP, compartilhado entre cadastro e login.
  const attempts = new Map()
  // Limpa janelas vencidas e permite até 20 tentativas no minuto contado desde a primeira.
  function limitAuth(req, res, next) {
    const now = Date.now()
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key)
    const entry = attempts.get(req.ip) ?? { until: now + 60000, count: 0 }
    attempts.set(req.ip, entry)
    check(++entry.count <= 20, 'Muitas tentativas. Tente novamente em um minuto.', 429)
    next()
  }

  // Valida os dados do titular e deriva a senha antes de reservar uma conexão para a transação.
  api.post('/register', limitAuth, async (req, res) => {
    const { email, password } = credentials(req.body ?? {})
    const info = profile(req.body)
    const salt = token()
    const hash = await derive(password, salt, 64)
    // Cria a conta e sua primeira sessão juntas. A restrição de e-mail único também cobre cadastros simultâneos.
    const { account, secret } = await transaction(pool, async client => {
      const { rows: [account] } = await client.query(`INSERT INTO users (email, salt, password_hash, profile, slug)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT(email) DO NOTHING RETURNING *`,
        [email, salt, hash, info, token()])
      check(account, 'Este e-mail já está cadastrado.', 409)
      return { account, secret: await session(client, req, account.id) }
    })
    setCookie(req, res, secret)
    res.status(201).json(accountView(account))
  })

  // Verifica a senha e usa a mesma mensagem de erro para credenciais incorretas e e-mails desconhecidos.
  api.post('/login', limitAuth, async (req, res) => {
    const { email, password } = credentials(req.body ?? {})
    const { rows: [account] } = await pool.query('SELECT * FROM users WHERE email = $1', [email])
    // Executa scrypt mesmo se a busca não encontrar uma conta.
    const hash = await derive(password, account?.salt ?? token(), 64)
    check(account && timingSafeEqual(hash, account.password_hash), 'E-mail ou senha incorretos.', 401)
    // Troca a sessão em uma única transação antes de enviar o novo cookie.
    const secret = await transaction(pool, client => session(client, req, account.id))
    setCookie(req, res, secret)
    res.json(accountView(account))
  })

  // Revoga a sessão no banco e remove o cookie do navegador.
  api.post('/logout', async (req, res) => {
    await session(pool, req)
    setCookie(req, res)
    res.json({ user: null, page: null })
  })
  // Restaura o estado do painel ao abrir ou recarregar o site.
  api.get('/me', async (req, res) => res.json(accountView(await current(req))))

  // Restringe a busca de cidades às contas autenticadas e limita o tamanho do texto pesquisado.
  api.get('/cities', async (req, res) => {
    check(await current(req), 'Entre na sua conta para buscar cidades.', 401)
    const q = field(req.query.q, 'a cidade', 160)
    res.json({ cities: searchCities(q) })
  })

  // Autentica antes de reservar memória para as fotos enviadas no formulário.
  api.put('/page', async (req, res, next) => {
    check(await current(req), 'Entre na sua conta para salvar.', 401)
    next()
  }, (req, res, next) => {
    // Encaminha erros de limite do Multer e converte outras falhas de leitura em erro de formulário.
    upload(req, res, error => {
      if (error instanceof multer.MulterError) return next(error)
      if (error) return next(new HttpError(400, 'Envio de fotos incompleto.'))
      next()
    })
  }, async (req, res) => {
    // Processa uma foto por vez e confere se a sessão continua ativa depois da conversão.
    const images = []
    for (const file of req.files ?? []) images.push(await normalizePhoto(file))
    const account = await current(req)
    check(account, 'Sua sessão expirou.', 401)
    const page = customization(req.body ?? {}, account)
    // Na edição, omitir as fotos mantém as três atuais. Se houver novas imagens, o conjunto deve estar completo.
    check(images.length === 3 || (!images.length && account.page), 'Envie três fotos.')
    // Grava a página e substitui as fotos pelas respectivas posições na mesma transação.
    await transaction(pool, async client => {
      await client.query('UPDATE users SET page = $1 WHERE id = $2', [page, account.id])
      for (const [position, image] of images.entries()) {
        await client.query(`INSERT INTO photos (user_id, position, image) VALUES ($1, $2, $3)
          ON CONFLICT (user_id, position) DO UPDATE SET image = EXCLUDED.image`,
          [account.id, position, image])
      }
    })
    res.json({ page: pageOf({ ...account, page }) })
  })

  // Entrega a página publicada a quem possui o link. O identificador já existe antes da primeira publicação.
  api.get('/public/:slug', async (req, res) => {
    const { rows: [account] } = await pool.query('SELECT profile, slug, page FROM users WHERE slug = $1', [req.params.slug])
    check(account?.page, 'Página não encontrada.', 404)
    res.json({ page: pageOf(account) })
  })
  // Entrega o WebP da posição solicitada apenas quando a página já foi publicada.
  api.get('/public/:slug/photos/:position', async (req, res) => {
    check(/^[0-2]$/.test(req.params.position), 'Foto não encontrada.', 404)
    const { rows: [photo] } = await pool.query(`SELECT image FROM photos JOIN users ON users.id = photos.user_id
      WHERE slug = $1 AND position = $2 AND page IS NOT NULL`, [req.params.slug, req.params.position])
    check(photo, 'Foto não encontrada.', 404)
    res.type('image/webp').send(Buffer.from(photo.image))
  })
  // Responde em JSON para rotas desconhecidas da API antes de chegar ao roteamento da interface.
  api.use((req, res) => res.status(404).json({ error: 'Rota não encontrada.' }))
  // Centraliza os erros da API. Detalhes de falhas internas ficam no log do servidor.
  api.use((error, req, res, next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message })
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Envie três fotos de até 8 MB cada.' })
    }
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Dados inválidos.' })
    }
    console.error(error.message)
    res.status(500).json({ error: 'Erro ao salvar ou buscar os dados.' })
  })
  // Serve os arquivos gerados pelo Vite e deixa a interface resolver os demais caminhos acessados diretamente.
  const dist = join(root, 'dist')
  app.use(express.static(dist))
  app.get(/.*/, (req, res) => res.sendFile(join(dist, 'index.html')))
  return app
}

// Abre a porta HTTP somente quando este arquivo inicia o processo. Os testes importam createApp diretamente.
if (import.meta.main) {
  const port = Number(process.env.PORT || 3001)
  const app = await createApp()
  // Informa o endereço local quando o servidor começa a aceitar conexões.
  app.listen(port, () => console.log(`Love to Love em http://localhost:${port}`))
}


