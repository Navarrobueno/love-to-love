import { Client } from 'pg'
import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { stdin } from 'node:process'

// A configuração usa a pasta atual. Interrompe a instalação se já houver um arquivo de ambiente.
if (existsSync('.env')) throw new Error('Arquivo .env existente. Configuração interrompida.')
// Lê a senha administrativa pela entrada padrão até o processo chamador fechar o fluxo.
let password = ''
stdin.setEncoding('utf8')
for await (const chunk of stdin) password += chunk
// Abre uma conexão administrativa local quando connect for chamado. Remove as quebras de linha finais do terminal.
const client = new Client({host:'127.0.0.1',port:5432,user:'postgres',database:'postgres',password:password.replace(/[\r\n]+$/, '')})
// Gera uma senha hexadecimal exclusiva para a aplicação, independente da senha do administrador.
const secret = randomBytes(32).toString('hex')
try {
  await client.connect()
  // Verifica os dois nomes antes de criar recursos para evitar reutilizar uma conta ou banco preexistente.
  const taken = await client.query("SELECT 1 FROM pg_database WHERE datname='love_to_love' UNION ALL SELECT 1 FROM pg_roles WHERE rolname='love_app'")
  if (taken.rowCount) throw new Error('Banco ou usuário já existe. Nenhuma alteração feita.')
  // Configura a sessão para gravar a senha do novo usuário com SCRAM-SHA-256.
  await client.query("SET password_encryption = 'scram-sha-256'")
  // Cria o usuário da aplicação usando apenas a senha hexadecimal gerada acima.
  await client.query("CREATE ROLE love_app LOGIN PASSWORD '" + secret + "'")
  // O PostgreSQL exige CREATE DATABASE fora de uma transação. Uma falha aqui pode deixar o usuário já criado.
  await client.query('CREATE DATABASE love_to_love OWNER love_app')
  // Cria o .env exclusivamente se ainda não existir, com os dados do usuário da aplicação.
  writeFileSync('.env',['PGHOST=127.0.0.1','PGPORT=5432','PGUSER=love_app','PGDATABASE=love_to_love','PGPASSWORD='+secret,''].join('\n'),{flag:'wx',mode:0o600})
  console.log('Banco love_to_love configurado.')
} catch (e) {
  // Sinaliza a falha ao instalador e prefere o código do PostgreSQL quando disponível.
  console.error(e.code || e.message)
  process.exitCode=1
// Encerra a conexão administrativa mesmo se alguma etapa da configuração falhar.
} finally { await client.end() }
