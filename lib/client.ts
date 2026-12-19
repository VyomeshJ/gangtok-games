import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { View, Guest, Payload } from './game'
let client: SupabaseClient | undefined
export function supabase() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    if (!url || !key)
      throw new Error('Room setup is incomplete. Add the Supabase settings and restart the app.')
    client = createClient(url, key, { auth: { detectSessionInUrl: false } })
  }
  return client
}
let signing: Promise<string> | undefined
async function session() {
  const db = supabase()
  let token = (await db.auth.getSession()).data.session?.access_token
  if (!token) {
    const { data, error } = await db.auth.signInAnonymously()
    if (error || !data.session)
      throw new Error('Could not sign in. Check your connection and try again.')
    token = data.session.access_token
  }
  return token
}
export class SaveError extends Error {
  constructor(
    message: string,
    public retry: boolean,
    public status = 0,
  ) {
    super(message)
  }
}
export async function send(
  op: string,
  code: string,
  data: Payload = {},
  id = crypto.randomUUID(),
): Promise<View | Guest> {
  if (!navigator.onLine) throw new SaveError('You’re offline. Reconnect to keep playing.', true)
  signing ??= session().finally(() => {
    signing = undefined
  })
  let token = await signing
  // Retry a lost acknowledgement with the same receipt ID.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch('/api/room', {
        method: 'POST',
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ ...data, op, code, actionId: id }),
      })
      if (attempt === 0 && response.status === 401) {
        const { data } = await supabase().auth.refreshSession()
        if (data.session) {
          token = data.session.access_token
          continue
        }
      }
      const body = await response.json()
      if (!response.ok)
        throw new SaveError(
          body.error ?? 'Could not save. Please try again.',
          response.status >= 500 || response.status === 429,
          response.status,
        )
      return body
    } catch (e) {
      if (attempt > 0 || !navigator.onLine || (e instanceof SaveError && e.status !== 503)) throw e
      await new Promise((resolve) => setTimeout(resolve, 450))
    }
  }
  throw new SaveError('Could not contact the room. Please retry.', true)
}
export const message = (e: unknown) =>
  e instanceof Error && !(e instanceof TypeError) ? e.message : 'Connection lost. Please try again.'
