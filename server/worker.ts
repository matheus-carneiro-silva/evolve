/** Cópia dos jogos na nuvem. O aparelho manda; aqui só se guarda, por código, com controle de revisão. */

interface Statement {
  bind(...values: (string | number)[]): Statement
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<{ meta: { changes: number } }>
}
/** O pedaço do D1 que este servidor usa. */
export interface Database {
  prepare(sql: string): Statement
}
export interface Env {
  DB: Database
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> }
  ASSETS: { fetch(request: Request): Promise<Response> }
}
interface Row {
  slot: number
  rev: number
  data: string
  updated_at: number
}

const MAX_BYTES = 32 * 1024
/** De onde o app Android abre as páginas. */
const APP_ORIGIN = 'https://localhost'
/** Mesmo alfabeto do jogo: sem 0, O, 1, I e L. */
const CODE = /^Bearer ([2-9A-HJKMNP-Z]{12})$/

const isDict = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

async function hash(code: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`evolve:${code}`))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const shown = (row: Row) => ({ slot: row.slot, rev: row.rev, data: JSON.parse(row.data) as unknown, updatedAt: row.updated_at })

async function put(request: Request, db: Database, owner: string, slot: number, json: (body: unknown, status?: number) => Response) {
  const bytes = await request.arrayBuffer()
  if (bytes.byteLength > MAX_BYTES) return json({ error: 'grande demais' }, 413)
  let body: unknown
  try {
    body = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return json({ error: 'texto inválido' }, 400)
  }
  if (!isDict(body) || !Number.isSafeInteger(body.baseRev) || (body.baseRev as number) < 0) return json({ error: 'pedido inválido' }, 400)
  const { data } = body
  if (!isDict(data) || !Number.isSafeInteger(data.version) || !isDict(data.player)) return json({ error: 'salvamento inválido' }, 400)

  const base = body.baseRev as number
  const text = JSON.stringify(data)
  // Começa pela hora: um código apagado e recriado nunca repete uma revisão que alguém ainda lembre.
  const now = Date.now()
  // Um só comando confere a revisão e grava: dois aparelhos ao mesmo tempo não passam os dois.
  const { meta } = await (base === 0
    ? db.prepare('INSERT INTO saves (code_hash, slot, rev, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(owner, slot, now, text, now)
    : db.prepare('UPDATE saves SET rev = rev + 1, data = ?, updated_at = ? WHERE code_hash = ? AND slot = ? AND rev = ?').bind(text, now, owner, slot, base)
  ).run()
  if (meta.changes) return json({ rev: base === 0 ? now : base + 1 })
  const { results } = await db.prepare('SELECT slot, rev, data, updated_at FROM saves WHERE code_hash = ? AND slot = ?').bind(owner, slot).all<Row>()
  return json(results[0] ? shown(results[0]) : { slot, rev: 0, data: null, updatedAt: 0 }, 409)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, origin: site } = new URL(request.url)
    if (!pathname.startsWith('/v1/')) return env.ASSETS.fetch(request)

    const origin = request.headers.get('Origin')
    if (origin && origin !== site && origin !== APP_ORIGIN) return new Response(null, { status: 403 })
    const headers = {
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      ...(origin
        ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, PUT, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' }
        : {}),
    }
    const json = (body: unknown, status = 200) => Response.json(body, { status, headers })
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })

    const slot = /^\/v1\/saves(?:\/([123]))?$/.exec(pathname)
    if (!slot) return json({ error: 'não existe' }, 404)
    const { success } = await env.LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'sem-origem' })
    if (!success) return json({ error: 'muitas tentativas' }, 429)
    const code = CODE.exec(request.headers.get('Authorization') ?? '')?.[1]
    if (!code) return json({ error: 'código inválido' }, 401)
    const owner = await hash(code)

    if (slot[1]) return request.method === 'PUT' ? put(request, env.DB, owner, Number(slot[1]), json) : json({ error: 'método' }, 405)
    if (request.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT slot, rev, data, updated_at FROM saves WHERE code_hash = ? ORDER BY slot').bind(owner).all<Row>()
      return json({ saves: results.map(shown) })
    }
    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM saves WHERE code_hash = ?').bind(owner).run()
      return new Response(null, { status: 204, headers })
    }
    return json({ error: 'método' }, 405)
  },
}
