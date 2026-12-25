import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Database } from '../../server/worker'

/** O banco da Cloudflare é SQLite: aqui, o do Node faz as vezes dele, com a tabela de verdade. */
export function memoryD1() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync('server/migrations/0001_saves.sql', 'utf8'))
  const prepare = (sql: string, args: (string | number)[] = []): ReturnType<Database['prepare']> => ({
    bind: (...values) => prepare(sql, values),
    all: async <T>() => ({ results: sqlite.prepare(sql).all(...args) as T[] }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...args).changes) } }),
  })
  const db: Database = { prepare: (sql) => prepare(sql) }
  return { db, rows: () => sqlite.prepare('SELECT * FROM saves ORDER BY slot').all() }
}
