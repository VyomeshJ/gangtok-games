import { test, expect } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { roles, slots, type Payload, type View } from '../lib/game'
import { decks } from '../server/content'
import { randomUUID } from 'node:crypto'

// Use only the same anonymous identity and public API key as a real phone.
test('direct requests cannot escape a room, switch roles or expose secrets', async ({ request }) => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Set the two public Supabase variables for the running test app.')
  const phones = await Promise.all(
    Array.from({ length: 5 }, async () => {
      const db = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
      const { data, error } = await db.auth.signInAnonymously()
      if (error || !data.session) throw new Error('Anonymous sign-in failed for test account')
      return { db, token: data.session.access_token }
    }),
  )
  let code = '',
    epoch = ''
  const raw = async (i: number, op: string, data: Payload = {}) =>
    request.post('/api/room', {
      headers: { authorization: 'Bearer ' + phones[i].token },
      data: { code, op, epoch, actionId: randomUUID(), ...data },
    })
  const run = async (i: number, op: string, data: Payload = {}) => {
    const r = await raw(i, op, data)
    expect(r.status(), op).toBe(200)
    const view = (await r.json()) as View
    epoch = view.epoch
    return view
  }
  const ready = async () => {
    for (let i = 0; i < 4; i++) await run(i, 'ready')
    await run(0, 'start')
  }
  const id = randomUUID()
  const start = await run(0, 'create', { mode: 4, names: ['A'], actionId: id })
  code = start.code
  expect((await run(0, 'create', { mode: 4, names: ['A'], actionId: id })).code).toBe(code)
  expect((await raw(1, 'join', { names: ['a'] })).status()).toBe(409)
  const joins = await Promise.all([1, 2, 3].map((i) => run(i, 'join', { names: ['user ' + i] })))
  expect(new Set(joins.map((x) => x.mine[0])).size).toBe(3)
  expect((await raw(4, 'join', { names: ['wrong seat'] })).status()).toBe(409)
  const stranger = await (await raw(4, 'sync')).json()
  expect(Object.keys(stranger).sort()).toEqual(['full', 'guest', 'mode'])
  expect((await raw(4, 'start', { me: start.me })).status()).toBe(403)
  expect((await request.post('/api/room', { data: { op: 'sync', code } })).status()).toBe(401)
  const outside = phones[4].db
  for (const table of ['gg_revision', 'gg_members']) {
    const { data, error } = await outside.from(table).select('*').eq('code', code)
    expect(error).toBeNull()
    expect(data).toEqual([])
  }
  const mine = await phones[0].db.from('gg_revision').select('*').eq('code', code).single()
  expect(Object.keys(mine.data).sort()).toEqual(['code', 'expires_at', 'rev'])
  const api = phones[1].db
  expect(
    (await api.rpc('gg_load', { p_code: code, p_uid: randomUUID(), p_id: randomUUID(), p_limit: false }))
      .error,
  ).toBeTruthy()
  expect(
    (
      await api.rpc('gg_save', {
        p_uid: randomUUID(),
        p_id: randomUUID(),
        p_rev: 1,
        p_state: { code },
        p_private: {},
        p_op: 'create',
      })
    ).error,
  ).toBeTruthy()
  expect((await api.schema('gangtok').from('secrets').select('*')).error).toBeTruthy()
  const who = (k: string) => (k === 'P1' ? 0 : joins.findIndex((j) => j.mine[0] === k) + 1)
  for (let i = 0; i < 4; i++) await run(i, 'ready')
  await run(0, 'plan', { games: [1, 2, 3, 4, 5] })
  await run(0, 'begin')
  await ready()
  const find = (id: number) => ({
    id,
    text: 'private object ' + id,
    photo: false,
    before: null,
    wasPhoto: false,
  })
  const actionId = randomUUID()
  const duplicate = await Promise.all([1, 2].map(() => raw(0, 'find', { ...find(1), actionId })))
  expect(duplicate.every((x) => x.ok())).toBe(true)
  const writes = await Promise.all(
    [2, 3, 4, 5, 6, 7].map((id) => raw(id % 2 ? 0 : who('P2'), 'find', find(id))),
  )
  expect(writes.filter((r) => r.ok())).toHaveLength(5)
  const same = await run(who('P2'), 'sync')
  expect(same.finds).toHaveLength(6)
  const enemy = await run(who('E1'), 'sync', { me: start.me, team: 'Pine' })
  expect(enemy.counts.Pine).toBe(6)
  expect(JSON.stringify(enemy)).not.toContain('private object')
  await run(0, 'lockList', { list: same.finds!.map((f) => [f.id, f.text, f.photo]), confirm: true })
  await run(who('E1'), 'lockList', { list: [], confirm: true })
  await run(0, 'reviewDone', { confirm: true })
  await run(0, 'next')
  await ready()
  for (let i = 0; i < 8; i++) {
    const role = roles(i)
    await run(who(role.actor), 'actorReady')
    expect((await raw(who(role.guesser), 'clock')).status()).toBe(403)
    await run(who(role.ref), 'clock')
    const actionId = randomUUID()
    const result = await run(who(role.ref), 'score', { points: 3, confirm: true, actionId })
    const replay = await run(who(role.ref), 'score', { points: 3, confirm: true, actionId })
    expect(replay.zoom).toEqual(result.zoom)
    expect(result.zoom).toHaveLength(i + 1)
    await run(0, 'next')
  }
  await run(0, 'next')
  await ready()
  for (let i = 0; i < 3; i++) {
    const before = await run(who('P2'), 'sync')
    expect(before.cards).toHaveLength(1)
    expect(before.solution).toBeUndefined()
    if (!i) expect(JSON.stringify(before)).not.toContain('SIKKIM')
    for (const slot of slots) await run(who(slot), 'read', { slot })
    expect((await run(0, 'sync')).solution).toBeUndefined()
    await run(0, 'reveal', { confirm: true })
    await run(0, 'next')
  }
  await run(0, 'next')
  await run(0, 'category', { category: 'Bollywood' })
  await ready()
  const title = (await run(0, 'peek')).prompt!
  expect(decks.Bollywood).toContain(title)
  for (const i of [1, 2, 3, 4])
    expect(await (await raw(i, 'peek', { actor: 'P1' })).json()).not.toHaveProperty('prompt')
  for (let i = 0; i < 8; i++) {
    const role = roles(i)
    await run(who(role.actor), 'actorReady')
    await run(who(role.ref), 'clock')
    await run(who(role.ref), 'score', { points: 2, confirm: true })
    await run(0, 'next')
  }
  await run(0, 'next')
  await ready()
  await run(who('E1'), 'pick', { slot: 'E1', choice: 2 })
  expect((await raw(who('E1'), 'pick', { slot: 'E1', choice: 0 })).status()).toBe(409)
  for (let i = 0; i < 4; i++) {
    const state = await run(i, 'sync')
    expect(state.lockedCount).toBe(1)
    expect(state.matches).toHaveLength(0)
    expect(state).not.toHaveProperty('picks')
    expect(JSON.stringify(state)).not.toContain('One souvenir?')
  }
  for (const slot of ['P1', 'P2', 'E2']) await run(who(slot), 'pick', { slot, choice: 1 })
  expect((await run(0, 'sync')).matches[0].points).toEqual({ Pine: 1, Ember: 0 })
  await run(0, 'leaveGame', { confirm: true })
  await run(0, 'plan', { games: [9] })
  await ready()
  const phrase = (await run(0, 'peek')).extra!.input!
  expect(typeof phrase).toBe('string')
  for (let i = 0; i < 4; i++) {
    expect((await run(i, 'sync')).extra).not.toHaveProperty('input')
    if (i !== 0) expect((await run(i, 'peek', { slot: 'P1' })).extra!.input).not.toEqual(phrase)
  }
  expect((await raw(who('E1'), 'passSketch', { slot: 'P1', value: ['0aabb'] })).status()).toBe(409)
  const line = ['10aaa4444']
  await run(0, 'passSketch', { slot: 'P1', value: line })
  for (let i = 0; i < 4; i++) {
    expect(JSON.stringify(await run(i, 'peek'))).not.toContain(line[0])
  }
  for (const k of ['P2', 'E1', 'E2']) await run(who(k), 'passSketch', { slot: k, value: ['02222'] })
  for (let i = 0; i < 4; i++) {
    const state = await run(i, 'peek')
    expect(state.extra!.input).toEqual(i === who('E1') ? line : ['02222'])
    expect(state.extra).not.toHaveProperty('album')
    expect(JSON.stringify(state)).not.toContain(phrase)
  }
  expect(await (await raw(4, 'peek')).json()).not.toHaveProperty('extra')
  await run(0, 'leaveGame', { confirm: true })
  await run(0, 'plan', { games: [10] })
  await ready()
  await run(who('E2'), 'commitChoice', { slot: 'E2', choice: 1 })
  for (let i = 0; i < 4; i++) {
    const state = await run(i, 'peek')
    expect(state.lockedCount).toBe(1)
    expect(state.extra).toEqual({})
    expect(state).not.toHaveProperty('picks')
  }
})
