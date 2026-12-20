// The database. A hosted Postgres is used when DATABASE_URL is set. Otherwise a full Postgres runs inside this
// process (PGlite) and saves to the .data folder, so the site works on a laptop with no internet.
const SCHEMA = `
create table if not exists users (
  id bigint generated always as identity primary key,
  email text not null unique,
  name text not null,
  agent_name text not null,
  role text not null check (role in ('buyer', 'seller')),
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id bigint not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_user on sessions(user_id);
create table if not exists deals (
  user_id bigint not null references users(id) on delete cascade,
  client_id text not null,
  at timestamptz not null,
  entry jsonb not null,
  primary key (user_id, client_id)
);
create index if not exists deals_at on deals(user_id, at);
create table if not exists attempts (
  key text not null,
  at timestamptz not null default now()
);
create index if not exists attempts_key on attempts(key, at);
create table if not exists funder (
  id int primary key check (id = 1),
  private_key text not null
);
create table if not exists grants (
  id bigint generated always as identity primary key,
  user_id bigint references users(id) on delete set null,
  address text not null,
  wei text not null,
  tx_hash text,
  at timestamptz not null default now()
);
create index if not exists grants_user on grants(user_id, at);
`

export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || ''

// Both drivers are wrapped to the same small shape: query(text, values) returns an array of rows.
export async function openDatabase({ url = databaseUrl(), folder } = {}) {
  let db
  if (url) {
    const { default: postgres } = await import('postgres')
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url)
    const sql = postgres(url, { max: 1, prepare: false, ssl: local ? false : 'require', idle_timeout: 20, connect_timeout: 10, onnotice: () => {} })
    db = { kind: 'postgres', query: async (text, values = []) => [...(await sql.unsafe(text, values))], close: () => sql.end({ timeout: 2 }) }
    for (const part of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await db.query(part)
  } else {
    if (!folder) return null // nowhere to save, so the website falls back to this browser's own storage
    const name = '@electric-sql/pglite' // kept out of the hosted build, which never needs it
    const [{ PGlite }, { mkdirSync }] = await Promise.all([import(name), import('node:fs')])
    if (!folder.startsWith('memory://')) mkdirSync(folder, { recursive: true })
    const pg = await PGlite.create(folder)
    await pg.exec(SCHEMA)
    db = { kind: 'pglite', query: async (text, values = []) => (await pg.query(text, values)).rows, close: () => pg.close() }
  }
  return db
}
