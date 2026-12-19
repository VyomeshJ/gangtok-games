import test from 'node:test'
import assert from 'node:assert/strict'
import { act, create, reconcile, snapshot, type Presence } from '../server/engine'
import {
  huntScore,
  roles,
  score,
  slots,
  type Payload,
  type View,
  type Game,
  type Lists,
} from '../lib/game'
import { decks } from '../server/content'

const start = 1800000000000
function table(mode: 2 | 4 = 4) {
  const r = create('a', { mode, names: mode === 2 ? ['आशा', 'Dev'] : ['आशा'] })
  const users = mode === 2 ? ['a', 'b'] : ['a', 'b', 'c', 'd']
  const seen: Presence = {}
  let now = start
  const doAs = (uid: string, op: string, args: Payload = {}) =>
    act(r, uid, seen, now, op, { epoch: r.s.epoch, ...args })
  const host = (op: string, a: Payload = {}) => doAs('a', op, a)
  users
    .slice(1)
    .forEach((id, i) => doAs(id, 'join', { names: mode === 2 ? ['Sam', 'Ari'] : ['Guest ' + i] }))
  for (const id of users) seen[r.p.users[id]] = now
  const ready = () => users.forEach((id) => doAs(id, 'ready'))
  const view = (id: string, peek = false) => snapshot(r, id, seen, now, 1, peek) as View
  function play(game: Game) {
    ready()
    host('begin')
    if (game !== 1) {
      r.s.game = game
      host('restart', { confirm: true })
    }
    ready()
    host('start')
  }
  return {
    r,
    seen,
    host,
    doAs,
    play,
    view,
    ready,
    travel: (ms: number) => {
      now += ms
      return reconcile(r, now)
    },
  }
}
const found = (id: number) => ({ id, text: 'item ' + id, photo: false })
const entry = (id: number) => ({ ...found(id), before: null, wasPhoto: false })
test('unique clues, overlaps, rejections, restoration, maximum of 16', () => {
  const lists: Lists = { Pine: [11, 9].map(found), Ember: [11, 4].map(found) }
  let calc = huntScore(lists)
  assert.deepEqual([calc.Pine, calc.Ember], [4, 2])
  assert.deepEqual(calc.shared, [11])
  lists.Pine[0].rejected = true
  calc = huntScore(lists)
  assert.deepEqual([calc.Pine, calc.Ember], [3, 4])
  assert.equal(calc.points(lists.Pine[0]), 0)
  lists.Pine[0].rejected = false
  assert.equal(huntScore(lists).Ember, 2)
  assert.equal(huntScore({ Pine: [7, 8, 9, 10, 11, 12].map(found), Ember: [] }).Pine, 16)
})
test('two players per shared phone, names normalized, identical name cannot reclaim a seat', () => {
  const r = create('a', { mode: 2, names: ['Asha', 'रवि'] })
  assert.throws(() => act(r, 'x', {}, start, 'join', { names: ['  ASHA', 'R'] }), /taken/)
  assert.deepEqual(snapshot(r, 'x', {}, start, 1), { guest: true, mode: 2, full: false, pin: undefined })
  act(r, 'b', {}, start, 'join', { names: ['蘭', 'X'] })
  assert.throws(() => act(r, 'c', {}, start, 'join', { names: ['C', 'D'] }), /full/)
  assert.throws(() => act(r, 'x', {}, start, 'pause', { epoch: r.s.epoch }), /Join/)
})
test('ready gate, locked teams and stale phases', () => {
  const { r, host, ready } = table()
  assert.throws(() => host('begin'), /Wait/)
  ready()
  const epoch = r.s.epoch
  host('begin')
  assert.throws(() => host('shuffle'))
  assert.throws(() => host('ready', { epoch }))
  assert.deepEqual(r.s.ready, [])
})
test('private shared finds, stale edits, MARG, max six and removal', () => {
  const { r, play, host, doAs, view } = table()
  play(1)
  host('find', entry(1))
  assert.equal(view('c').finds?.[0].text, 'item 1')
  assert.deepEqual(view('b').finds, [])
  assert.equal(view('b').counts.Pine, 1)
  assert.ok(!JSON.stringify(view('b')).includes('item 1'))
  assert.throws(() => doAs('c', 'find', entry(1)), /partner/)
  assert.throws(
    () => host('find', { ...entry(12), photo: true, text: 'Mountain Apple Rain' }),
    /four words/,
  )
  host('find', { ...entry(12), text: 'Moon Apple Rain Gold' })
  for (const i of [2, 3, 4, 5]) doAs('c', 'find', entry(i))
  assert.throws(() => host('find', entry(7)), /Six/)
  host('remove', { id: 1, before: 'item 1', wasPhoto: false })
  host('find', { ...entry(6), text: '', photo: true })
  assert.equal(r.p.finds.Pine.length, 6)
})
test('server hunt deadline freezes on pause, moves to review once, rejects late edits', () => {
  const { r, host, play, travel } = table(2)
  play(1)
  const epoch = r.s.epoch
  travel(5000)
  host('pause')
  travel(900000)
  assert.equal(r.s.phase, 'hunt')
  assert.throws(() => host('find', entry(1)), /paused/)
  host('resume')
  assert.equal(r.s.deadline, start + 1500000)
  assert.equal(travel(595000), true)
  assert.equal(travel(500000), false)
  assert.equal(r.s.phase, 'review')
  assert.throws(() => host('find', { ...entry(1), epoch }))
  host('reviewDone', { confirm: true })
  assert.equal(r.s.phase, 'result')
})
test('eight showing players and opposing referees rotate in order', () => {
  const all = Array.from({ length: 8 }, (_, i) => roles(i))
  assert.equal(all.map((v) => v.actor).join(), 'P1,E1,P2,E2,P1,E1,P2,E2')
  assert.equal(all.map((v) => v.ref).join(), 'E1,P1,E2,P2,E1,P1,E2,P2')
  assert.equal(all.map((v) => v.guesser).join(), 'P2,E2,P1,E1,P2,E2,P1,E1')
})
test('spoken answer can be judged after zero, corrected once per version, restart preserves hunt', () => {
  const { r, host, play, travel, doAs, view } = table(2)
  play(2)
  r.s.lists = { Pine: [found(10)], Ember: [] }
  host('actorReady')
  assert.throws(() => host('clock'), /referee/)
  doAs('b', 'clock')
  assert.equal(r.s.deadline, start + 20000)
  travel(20005)
  assert.equal(r.s.second, true)
  assert.equal(r.s.deadline, start + 30000)
  travel(54000)
  assert.equal(view('a').phase, 'clock')
  const epoch = r.s.epoch
  doAs('b', 'score', { points: 1, confirm: true })
  assert.throws(() => doAs('b', 'score', { points: 3, confirm: true, epoch }))
  doAs('b', 'correct', { points: 3, confirm: true })
  assert.equal(score(r.s, 'Pine').core, 6)
  assert.equal(r.s.zoom[0].log.length, 1)
  host('restart', { confirm: true })
  assert.equal(score(r.s, 'Pine').core, 3)
  assert.equal(r.s.zoom.length, 0)
})
test('all three locks, card filtering, editor rotation, drafts, hint and gentle retry', () => {
  const { play, view, doAs, host } = table()
  play(3)
  const order = ['Lal Bazaar', 'MG Marg', 'Tadong', 'Deorali']
  const solutions = [order, [...'4258'], ['C']]
  const player = ['a', 'c', 'b', 'd']
  for (const [i, draft] of solutions.entries()) {
    assert.equal(view('c').cards?.length, 1)
    assert.equal(view('b').solution, undefined)
    slots.forEach((slot, j) => doAs(player[j], 'read', { slot }))
    assert.equal(view('a').cards?.length, 4)
    assert.throws(() => doAs('d', 'draft', { draft }))
    doAs(player[i], 'check')
    assert.ok(view('a').wrong)
    host('hint')
    assert.ok(view('d').hint)
    doAs(player[i], 'draft', { draft })
    assert.deepEqual(view('d').draft, draft)
    doAs(player[i], 'check')
    assert.ok(view('d').solution)
    host('next')
  }
  assert.equal(view('a').phase, 'result')
})
test('shared phone shows next clue only, reveal requires confirmation', () => {
  const { play, view, host, doAs } = table(2)
  play(3)
  assert.equal(view('a').cards?.length, 1)
  assert.ok(!JSON.stringify(view('a')).includes('Tadong'))
  slots.forEach((slot, i) => doAs(i < 2 ? 'a' : 'b', 'read', { slot }))
  assert.throws(() => host('reveal'), /confirm/)
  host('reveal', { confirm: true })
  assert.ok(view('b').solution)
})
test('silent cinema has actor-only prompts, no repeats, one skip, same deadline, maximum eight', () => {
  const { play, view, host, doAs, r } = table(2)
  play(4)
  const seen = new Set<string>()
  for (let i = 0; i < 8; i++) {
    const actor = i % 2 ? 'b' : 'a',
      ref = i % 2 ? 'a' : 'b'
    assert.equal(view(ref, true).prompt, undefined)
    assert.equal(view(actor).prompt, undefined)
    const card = view(actor, true).prompt!
    assert.ok(decks.Everyday.includes(card))
    seen.add(card)
    doAs(actor, 'actorReady')
    doAs(ref, 'clock')
    const until = r.s.deadline
    doAs(actor, 'skipPrompt')
    assert.throws(() => doAs(actor, 'skipPrompt'))
    assert.equal(until, r.s.deadline)
    const final = view(actor, true).prompt!
    seen.add(final)
    doAs(ref, 'score', { points: 2, confirm: true })
    assert.equal(view(ref).cinema[i].prompt, final)
    host('next')
  }
  assert.equal(seen.size, 16)
  assert.equal(score(r.s, 'Ember').cinema, 8)
  assert.equal(score(r.s, 'Ember').core, 0)
})
test('private picks, duplicate lock and reveal only after all four, score both or void', () => {
  const { play, view, host, doAs, seen, r } = table(2)
  play(5)
  host('pick', { slot: 'P1', choice: 2 })
  assert.throws(() => host('pick', { slot: 'P1', choice: 0 }))
  assert.equal(view('a').nextPicker, 'P2')
  assert.equal(view('b').lockedCount, 1)
  assert.ok(!('picks' in view('a')))
  assert.equal(view('a').matches.length, 0)
  host('pick', { slot: 'P2', choice: 2 })
  doAs('b', 'pick', { slot: 'E1', choice: 1 })
  doAs('b', 'pick', { slot: 'E2', choice: 1 })
  assert.deepEqual(view('a').matches[0].points, { Pine: 1, Ember: 1 })
  host('seen')
  assert.throws(() => host('next'))
  doAs('b', 'seen')
  host('next')
  host('pick', { slot: 'P1', choice: 2 })
  assert.throws(() => host('void', { confirm: true }))
  seen[r.p.users.b] -= 40000
  host('void', { confirm: true })
  assert.equal(view('a').matches[1].picks, undefined)
  assert.deepEqual(r.p.picks, {})
})
test('host recovery waits a minute and rebind removes old access while preserving seats', () => {
  const { host, doAs, view, r, travel } = table(2)
  const previous = r.p.users.a
  assert.throws(() => doAs('b', 'recover'))
  travel(60000)
  doAs('b', 'recover')
  assert.throws(() => host('transfer', { device: previous, confirm: true }), /host/)
  doAs('x', 'request', { label: 'Asha' })
  const pin = view('b').requests![0].pin
  doAs('b', 'replace', { device: previous, pin, confirm: true })
  assert.equal(view('x').me, previous)
  assert.ok('guest' in view('a'))
  assert.throws(() => host('ready'))
})
