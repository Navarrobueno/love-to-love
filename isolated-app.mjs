import { randomBytes } from 'node:crypto'
import { Pool } from 'pg'
import { createApp } from './server.mjs'

// Cria uma aplicação com um esquema PostgreSQL exclusivo para cada execução de teste.
export async function isolatedApp() {
  const schema = 'test_' + randomBytes(12).toString('hex')
  // Este pool cria e remove o esquema usando as credenciais configuradas para os testes.
  const admin = new Pool()
  // Cada conexão da aplicação procura as tabelas apenas no esquema temporário.
  const pool = new Pool({ options: '-c search_path=' + schema })
  // Encerra as conexões da aplicação antes de excluir as tabelas temporárias e liberar o outro pool.
  async function close() {
    try {
      if (!pool.ended) await pool.end()
      await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
    } finally {
      await admin.end()
    }
  }
  try {
    await admin.query('CREATE SCHEMA ' + schema)
    const app = await createApp({ pool, secure: false })
    app.locals.close = close
    return app
  } catch (error) {
    await close()
    throw error
  }
}
