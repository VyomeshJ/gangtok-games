import 'server-only'
import { createClient } from '@supabase/supabase-js'
import {
  GameError,
  act,
  create,
  ensure,
  reconcile,
  snapshot,
  type Room,
  type Presence,
} from '@/server/engine'
import { validCode, type Payload } from '@/lib/game'

export const dynamic = 'force-dynamic'
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Authorization' },
  })

export async function POST(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.SUPABASE_SECRET_KEY
    ensure(url && key, 'The room service needs Supabase configuration.', 503)
    const auth = req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]
    ensure(auth, 'Sign in to play.', 401)
    ensure(
      req.headers.get('content-type')?.startsWith('application/json') &&
        Number(req.headers.get('content-length') || 0) < 8192,
      'Invalid request.',
      400,
    )
    const raw = await req.text()
    ensure(raw.length < 8192, 'Request too large.', 400)
    let a: Payload
    try {
      a = JSON.parse(raw)
    } catch {
      throw new GameError('Send valid JSON.')
    }
    ensure(a && typeof a === 'object' && typeof a.op === 'string', 'Invalid request.', 400)
    const { op, code, actionId: id } = a
    ensure(
      op === 'create' || (typeof code === 'string' && validCode(code)),
      'Use the six letters or numbers on the host’s phone.',
      400,
    )
    ensure(
      typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id),
      'Invalid action ID.',
      400,
    )
    const db = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
    })
    const {
      data: { user },
      error,
    } = await db.auth.getUser(auth)
    if (error && (!error.status || error.status >= 500 || error.status === 429))
      throw new GameError('Could not verify your connection. Please retry.', 503)
    ensure(!error && user, 'Your sign-in expired. Reconnect to play.', 401)
    const uid = user.id
    const read = op === 'sync' || op === 'peek'
    for (let attempt = 0; attempt < 10; attempt++) {
      const { data, error } = await db.rpc('gg_load', {
        p_code: op === 'create' ? null : code,
        p_uid: uid,
        p_id: id,
        p_limit: attempt === 0,
      })
      ensure(!error && data, 'Room service unavailable. Please retry.', 503)
      ensure(!data.limited, 'Too many attempts. Wait a minute and try again.', 429)
      ensure(!data.missing, 'No active room for that code. Check it or start a new room.', 404)
      const fresh = !data.s
      ensure(!fresh || op === 'create', 'That room has expired.', 404)
      const room: Room = fresh ? create(uid, a) : { s: data.s, p: data.p }
      const now: number = data.now ?? Date.now()
      const seen: Presence = data.seen ?? {}
      const rev: number = data.rev ?? 0
      const changed = !fresh && reconcile(room, now)
      const apply = !fresh && !data.saved && !read && !changed
      if (apply) act(room, uid, seen, now, op, a)
      if (!fresh && !apply && !changed) {
        if (op === 'peek') ensure(a.epoch === room.s.epoch, 'This turn has ended.')
        return reply(snapshot(room, uid, seen, now, rev, op === 'peek'))
      }
      const { data: next, error: saveError } = await db.rpc('gg_save', {
        p_uid: uid,
        p_id: changed ? null : id,
        p_rev: rev,
        p_state: room.s,
        p_private: room.p,
        p_op: changed ? 'tick' : op,
      })
      ensure(!saveError, 'Could not save your change. Please retry.', 503)
      if (!next || (changed && !read)) continue
      return reply(snapshot(room, uid, seen, now, next, op === 'peek'))
    }
    throw new GameError('Several phones updated at once. Please retry.', 409)
  } catch (err) {
    if (err instanceof GameError) return reply({ error: err.message }, err.status)
    return reply({ error: 'The room could not be reached. Please retry.' }, 503)
  }
}
