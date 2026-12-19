import { ensure, GameError, clean, shuffle, transition } from './common'
export { ensure, GameError } from './common'
import { startExtra, extraView, extraAction, type ExtraState } from './extra'
import { library } from '../lib/collection'
import { randomInt, randomUUID } from 'node:crypto'
import {
  alphabet,
  gamePoints,
  type Playable,
  devices,
  nameOf,
  roles,
  slots,
  team,
  type PublicState,
  type Payload,
  type View,
  type Slot,
  type Lists,
  type Category,
  type Game,
  type Phase,
  type Guest,
} from '../lib/game'
import { questions, decks, locks, clues } from './content'

export type Private = {
  users: Record<string, string>
  requests: { uid: string; label: string; pin: string; until: number }[]
  finds: Lists
  picks: Partial<Record<Slot, number>>
  bags: Partial<Record<Category, string[]>> & { extra?: ExtraState }
  prompt?: string
}
export type Room = { s: PublicState; p: Private }
export type Presence = Record<string, number>
export const code = () => Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')
const empty = (): Lists => ({ Pine: [], Ember: [] })
function initial(code: string, mode: 2 | 4, host: string): PublicState {
  return {
    code,
    mode,
    people: {},
    host,
    ready: [],
    phase: 'lobby',
    game: 0,
    epoch: randomUUID(),
    deadline: null,
    paused: null,
    locked: [],
    counts: { Pine: 0, Ember: 0 },
    category: 'Everyday',
    turn: 0,
    second: false,
    actorReady: false,
    skipped: false,
    zoom: [],
    cinema: [],
    lock: 0,
    read: [],
    draft: [],
    wrong: false,
    matches: [],
    done: [],
    lineup: [],
    completed: {},
    seenResult: [],
  }
}
function secrets(): Private {
  return { users: {}, requests: [], finds: empty(), picks: {}, bags: {} }
}
function parseLineup(list: unknown): Playable[] {
  ensure(
    Array.isArray(list) &&
      list.length > 0 &&
      list.length <= library.length &&
      new Set(list).size === list.length &&
      list.every((g) => library.includes(g)),
    'Pick one or more different games.',
  )
  return [...list]
}
export function create(uid: string, a: Payload, roomCode = code()): Room {
  ensure(a.mode === 2 || a.mode === 4, 'Choose two or four phones.')
  const r = { s: initial(roomCode, a.mode, ''), p: secrets() }
  if (a.games !== undefined) r.s.lineup = parseLineup(a.games)
  join(r, uid, a)
  r.s.host = r.p.users[uid]
  return r
}
function join({ s, p }: Room, uid: string, a: Payload) {
  if (p.users[uid]) return
  ensure(
    s.phase === 'lobby' && devices(s).length < s.mode,
    'This room is full or play has started. Ask the host for a phone replacement.',
  )
  ensure(Array.isArray(a.names) && a.names.length === 4 / s.mode, `Enter ${4 / s.mode} name(s).`)
  const names = a.names.map((v) => clean(v))
  const all = [...Object.values(s.people).map((v) => v.name), ...names].map((n) =>
    n.toLocaleLowerCase('en-IN'),
  )
  ensure(new Set(all).size === all.length, 'That name is taken. Add an initial or nickname.')
  const open = (s.mode === 2 ? slots : (['P1', 'E1', 'P2', 'E2'] as const)).filter((k) => !s.people[k])
  const device = randomUUID()
  for (const [i, name] of names.entries()) s.people[open[i]] = { name, device }
  p.users[uid] = device
}
function review({ s, p }: Room, at: number) {
  s.lists = structuredClone(p.finds)
  s.locked = ['Pine', 'Ember']
  transition(s, 'review', at + 300000)
}
export function reconcile(r: Room, now: number) {
  const s = r.s
  if (s.paused !== null || !s.deadline || now < s.deadline) return false
  if (s.phase === 'study') {
    transition(s, 'recall')
    return true
  }
  if (s.phase === 'hunt') {
    review(r, s.deadline)
    return true
  }
  if (s.phase === 'clock' && s.game === 2 && !s.second) {
    s.second = true
    s.deadline += 10000
    return true
  }
  return false
}
function rules(r: Room, g: Game) {
  const { s, p } = r
  // Keep the last completed score if a replay is abandoned.
  s.completed ??= {}
  for (const id of s.done)
    if (id && !s.completed[id])
      s.completed[id] = { Pine: gamePoints(s, id, 'Pine'), Ember: gamePoints(s, id, 'Ember') }
  s.game = g
  s.turn = 0
  s.ready = []
  s.actorReady = false
  s.skipped = false
  s.second = false
  s.seenResult = []
  s.extraScore = undefined
  p.bags.extra = undefined
  p.picks = {}
  s.hint = undefined
  s.solution = undefined
  s.wrong = false
  s.read = []
  if (g === 1) {
    s.lists = undefined
    s.counts = { Pine: 0, Ember: 0 }
    s.locked = []
    p.finds = empty()
  }
  if (g === 2) s.zoom = []
  if (g === 3) {
    s.lock = 0
    resetLock(s)
  }
  if (g === 4) {
    s.cinema = []
    p.prompt = undefined
  }
  if (g === 5) {
    s.matches = []
    p.picks = {}
  }
  transition(s, 'rules')
}
function resetLock(s: PublicState) {
  s.read = []
  s.draft = s.lock === 1 ? ['', '', '', ''] : []
  s.hint = undefined
  s.solution = undefined
  s.wrong = false
}
function draw({ s, p }: Room) {
  if (!p.bags[s.category]?.length) p.bags[s.category] = shuffle([...decks[s.category]])
  p.prompt = p.bags[s.category]!.pop()
}
function startTurn(r: Room) {
  const { s } = r
  s.second = false
  s.actorReady = false
  s.skipped = false
  s.seenResult = []
  if (s.game === 4) draw(r)
  transition(s, s.game === 5 ? 'picks' : 'prepare')
}
function result(s: PublicState) {
  ensure(s.game)
  s.completed ??= {}
  s.completed[s.game] = { Pine: gamePoints(s, s.game, 'Pine'), Ember: gamePoints(s, s.game, 'Ember') }
  if (!s.done.includes(s.game)) s.done.push(s.game)
  transition(s, 'result')
}
export const active = (r: Room, uid: string) =>
  slots.filter((k) => r.s.people[k]?.device === r.p.users[uid] && !!r.p.users[uid])
const absent = (seen: Presence, id: string, now: number, ms = 35000) => now - (seen[id] ?? 0) >= ms
export function snapshot(
  r: Room,
  uid: string,
  seen: Presence,
  now: number,
  rev: number,
  peek = false,
): View | Guest {
  const { s, p } = r,
    me = p.users[uid]
  if (!me)
    return {
      guest: true,
      mode: s.mode,
      full: s.phase !== 'lobby' || devices(s).length >= s.mode,
      pin: p.requests.find((q) => q.uid === uid && q.until > now)?.pin,
    }
  const mine = active(r, uid),
    online = devices(s).filter((d) => d === me || !absent(seen, d, now))
  const v: View = {
    ...structuredClone(s),
    me,
    mine,
    now,
    rev,
    online,
    recoverable: me !== s.host && absent(seen, s.host, now, 60000),
    disconnected: online.length < devices(s).length,
  }
  if (s.host === me)
    v.requests = p.requests.filter((q) => q.until > now).map(({ label, pin }) => ({ label, pin }))
  if (s.phase === 'hunt' || s.phase === 'review') v.clues = clues
  if (s.phase === 'hunt') v.finds = p.finds[team(mine[0])]
  if (s.game === 3 && ['cards', 'puzzle', 'solved'].includes(s.phase)) {
    const lock = locks[s.lock]
    const current = mine.find((k) => !s.read.includes(k))
    v.cards = slots.flatMap((k, i) =>
      s.phase !== 'cards' || current === k || (mine.includes(k) && s.read.includes(k))
        ? [{ slot: k, text: lock.cards[i] }]
        : [],
    )
    if (s.phase !== 'cards') v.options = lock.options
    if (s.lock === 1) v.order = locks[0].answer
    v.note = lock.note
  }
  if (
    s.game === 4 &&
    peek &&
    mine.includes(roles(s.turn).actor) &&
    ['prepare', 'clock'].includes(s.phase) &&
    s.paused === null
  )
    v.prompt = p.prompt
  if (s.game === 5 && ['picks', 'pickResult'].includes(s.phase)) {
    const [question, ...choices] = questions[s.turn]
    v.question = question
    v.choices = choices
    if (s.phase === 'picks') {
      v.lockedCount = Object.keys(p.picks).length
      v.nextPicker = mine.find((k) => p.picks[k] === undefined)
    }
  }
  v.lineup ??= []
  if (s.game >= 6 && p.bags.extra) extraView(r, v, peek && s.paused === null)
  return v
}
export function act(r: Room, uid: string, seen: Presence, now: number, op: string, a: Payload) {
  const { s, p } = r,
    me = p.users[uid]
  if (op === 'join') return join(r, uid, a)
  if (op === 'request') {
    ensure(!me)
    p.requests = p.requests.filter((q) => q.until > now && q.uid !== uid)
    ensure(p.requests.length < 8, 'Too many requests. Wait a few minutes.')
    let pin = code()
    while (p.requests.some((q) => q.pin === pin)) pin = code()
    p.requests.push({ uid, label: clean(a.label), pin, until: now + 300000 })
    return
  }
  ensure(me, 'Join this room first.', 403)
  const mine = active(r, uid),
    side = team(mine[0]),
    { actor, ref } = roles(s.turn)
  const host = () => ensure(me === s.host, 'Only the host can do that.', 403)
  const phase = (...allowed: Phase[]) => ensure(allowed.includes(s.phase))
  const referee = () => ensure(mine.includes(ref), 'Only the referee can do that.', 403)
  const acting = () => ensure(mine.includes(actor), 'Only the acting player can do that.', 403)
  const confirmed = () => ensure(a.confirm === true, 'Please confirm first.')
  ensure(a.epoch === s.epoch)
  if (op === 'recover') {
    ensure(me !== s.host && absent(seen, s.host, now, 60000), 'The host has reconnected.')
    s.host = me
    return
  }
  if (op === 'transfer' || op === 'replace') {
    host()
    confirmed()
    ensure(
      typeof a.device === 'string' && devices(s).includes(a.device) && a.device !== me,
      'Choose a different phone.',
    )
    if (op === 'transfer') {
      s.host = a.device
      return
    }
    const request = p.requests.find((q) => q.pin === a.pin && q.until > now)
    ensure(request && !p.users[request.uid], 'That request expired. Please request again.')
    const old = Object.keys(p.users).find((id) => p.users[id] === a.device)!
    delete p.users[old]
    p.users[request.uid] = a.device
    p.requests = p.requests.filter((q) => q !== request)
    s.ready = s.ready.filter((d) => d !== a.device)
    return
  }
  if (op === 'pause') {
    host()
    ensure(s.game > 0 && s.paused === null && s.phase !== 'finish')
    s.paused = now
    s.epoch = randomUUID()
    return
  }
  if (op === 'resume') {
    host()
    ensure(s.paused !== null)
    if (s.deadline) s.deadline += now - s.paused
    s.paused = null
    s.epoch = randomUUID()
    return
  }
  if (op === 'fresh') {
    host()
    confirmed()
    phase('finish', 'result')
    r.s = { ...initial(s.code, s.mode, me), people: s.people }
    r.p = { ...secrets(), users: p.users }
    return
  }
  if (op === 'restart') {
    host()
    confirmed()
    ensure(s.game !== 0 && s.phase !== 'finish')
    rules(r, s.game)
    return
  }
  ensure(s.paused === null, 'The host paused play.')
  const setReady = () => {
    if (!s.ready.includes(me)) s.ready.push(me)
  }
  const allReady = () =>
    ensure(
      devices(s).length === s.mode && devices(s).every((d) => s.ready.includes(d)),
      'Wait for every phone to be ready.',
    )
  const advance = () => {
    const g = s.lineup?.shift()
    ensure(g, 'Choose a game first.')
    rules(r, g)
  }
  if (s.game >= 6 && p.bags.extra && !['result', 'finish'].includes(s.phase)) {
    if (extraAction(r, mine, me === s.host, now, op, a, () => result(s))) return
  }
  switch (op) {
    case 'plan':
      host()
      phase('lobby', 'result', 'choose', 'finish')
      s.lineup = parseLineup(a.games)
      if (s.phase !== 'lobby') advance()
      return
    case 'leaveGame':
      host()
      confirmed()
      ensure(s.game && !['result', 'finish'].includes(s.phase))
      rules(r, s.game)
      s.game = 0
      transition(s, 'choose')
      return
    case 'ready':
      phase('rules', 'lobby')
      setReady()
      return
    case 'unready':
      phase('rules', 'lobby')
      s.ready = s.ready.filter((d) => d !== me)
      return
    case 'swap':
    case 'shuffle': {
      host()
      phase('lobby')
      ensure(s.mode === 4 && devices(s).length === 4)
      if (op === 'swap') {
        const x = slots.find((k) => k === a.from),
          y = slots.find((k) => k === a.to)
        ensure(x && y && x !== y)
        ;[s.people[x], s.people[y]] = [s.people[y], s.people[x]]
      } else {
        const players = shuffle(slots.map((k) => s.people[k]))
        slots.forEach((k, i) => {
          s.people[k] = players[i]
        })
      }
      s.ready = []
      s.epoch = randomUUID()
      return
    }
    case 'begin':
      host()
      phase('lobby')
      allReady()
      advance()
      return
    case 'category':
      host()
      phase('rules')
      ensure(s.game === 4 && (a.category === 'Everyday' || a.category === 'Bollywood'))
      s.category = a.category
      s.ready = []
      s.epoch = randomUUID()
      return
    case 'start':
      host()
      phase('rules')
      allReady()
      if (s.game === 1) transition(s, 'hunt', now + 600000)
      else if (s.game === 3) transition(s, 'cards')
      else if (s.game >= 6) startExtra(r, now)
      else startTurn(r)
      return
    case 'find':
    case 'remove': {
      phase('hunt')
      ensure(!s.locked.includes(side) && now < s.deadline!, 'Your list is locked.')
      const id = a.id
      ensure(typeof id === 'number' && Number.isInteger(id) && id >= 1 && id <= 12)
      const list = p.finds[side],
        index = list.findIndex((f) => f.id === id)
      ensure(
        (list[index]?.text ?? null) === a.before && (list[index]?.photo ?? false) === a.wasPhoto,
        'Your partner changed this clue. Reopen it to edit.',
      )
      if (op === 'remove') {
        ensure(index >= 0)
        list.splice(index, 1)
      } else {
        ensure(index >= 0 || list.length < 6, 'Six finds already. Remove one to make space.')
        const photo = a.photo === true
        const text = photo && !a.text ? '' : clean(a.text, 160)
        if (id === 12) {
          const words = text.split(' ')
          ensure(
            words.length === 4 &&
              words
                .map((w) => w[0])
                .join('')
                .toUpperCase() === 'MARG',
            'Enter four words starting with M, A, R and G, in that order.',
          )
        }
        ensure(
          !text || !list.some((f) => f.id !== id && f.text.toLowerCase() === text.toLowerCase()),
          'Choose a different object for this clue.',
        )
        list.splice(index < 0 ? list.length : index, index < 0 ? 0 : 1, { id, text, photo })
      }
      s.counts[side] = list.length
      return
    }
    case 'lockList':
      phase('hunt')
      confirmed()
      ensure(!s.locked.includes(side))
      ensure(
        JSON.stringify(p.finds[side].map((f) => [f.id, f.text, f.photo])) === JSON.stringify(a.list),
        'Your list changed. Check it before locking.',
      )
      s.locked.push(side)
      if (s.locked.length === 2) review(r, now)
      return
    case 'judge': {
      phase('review')
      host()
      ensure(a.team === 'Pine' || a.team === 'Ember')
      const f = s.lists![a.team].find((f) => f.id === a.id)
      ensure(f && typeof a.reject === 'boolean' && !!f.rejected !== a.reject)
      f.reason = clean(a.reason, 120)
      f.rejected = a.reject
      return
    }
    case 'reviewDone':
      phase('review')
      host()
      confirmed()
      result(s)
      return
    case 'actorReady':
      phase('prepare')
      acting()
      s.actorReady = true
      return
    case 'clock':
      phase('prepare')
      referee()
      ensure(s.actorReady || (s.game === 2 && a.spoken === true))
      transition(s, 'clock', now + (s.game === 2 ? 20000 : 45000))
      return
    case 'zoomOut':
      phase('clock')
      referee()
      ensure(s.game === 2 && !s.second)
      s.second = true
      s.deadline = now + 10000
      return
    case 'skipPrompt':
      phase('prepare', 'clock')
      acting()
      ensure(s.game === 4 && !s.skipped && (!s.deadline || now < s.deadline))
      s.skipped = true
      draw(r)
      return
    case 'score':
    case 'correct': {
      referee()
      confirmed()
      if (op === 'score') phase('clock')
      else phase('turnResult')
      const points = a.points
      ensure(typeof points === 'number' && (s.game === 2 ? [0, 1, 3] : [0, 2]).includes(points))
      if (op === 'score' && points === 1) ensure(s.second, 'Zoom out before the second guess.')
      const turns = s.game === 2 ? s.zoom : s.cinema
      if (op === 'score') {
        ensure(turns.length === s.turn)
        turns.push({ points, prompt: s.game === 4 ? p.prompt : undefined, log: [] })
        p.prompt = undefined
        transition(s, 'turnResult')
      } else {
        const row = turns[s.turn]
        ensure(row.points !== points)
        row.log.push(`${nameOf(s, ref)} corrected ${row.points} → ${points} points.`)
        row.points = points
        s.epoch = randomUUID()
      }
      return
    }
    case 'read': {
      phase('cards')
      const k = mine.find((k) => !s.read.includes(k))
      ensure(k && k === a.slot)
      s.read.push(k)
      if (s.read.length === 4) transition(s, 'puzzle')
      return
    }
    case 'draft': {
      phase('puzzle')
      ensure(mine.includes(slots[s.lock]), 'It’s another player’s turn to edit.', 403)
      const draft = a.draft
      ensure(Array.isArray(draft) && draft.length <= 4 && draft.every((x) => typeof x === 'string'))
      if (s.lock === 1) ensure(draft.length === 4 && draft.every((x) => /^\d?$/.test(x)))
      else
        ensure(
          (s.lock === 0 || draft.length <= 1) &&
            new Set(draft).size === draft.length &&
            draft.every((x) => locks[s.lock].options.includes(x)),
        )
      s.draft = draft
      s.wrong = false
      return
    }
    case 'hint':
      phase('puzzle')
      s.hint = locks[s.lock].hint
      return
    case 'check':
    case 'reveal': {
      phase('puzzle')
      const puzzle = locks[s.lock]
      if (op === 'reveal') confirmed()
      else {
        ensure(mine.includes(slots[s.lock]))
        if (JSON.stringify(s.draft) !== JSON.stringify(puzzle.answer)) {
          s.wrong = true
          return
        }
      }
      s.draft = [...puzzle.answer]
      s.solution = puzzle.why
      s.wrong = false
      transition(s, 'solved')
      return
    }
    case 'pick':
    case 'void': {
      phase('picks')
      const picks = p.picks
      if (op === 'void') {
        host()
        confirmed()
        ensure(
          devices(s).some((d) => d !== me && absent(seen, d, now)),
          'Wait for a disconnected phone before voiding.',
        )
        s.matches.push({ question: questions[s.turn][0], points: { Pine: 0, Ember: 0 } })
      } else {
        const k = mine.find((k) => picks[k] === undefined)
        ensure(k && a.slot === k && typeof a.choice === 'number' && [0, 1, 2].includes(a.choice))
        picks[k] = a.choice
        if (Object.keys(picks).length !== 4) return
        s.matches.push({
          question: questions[s.turn][0],
          picks: picks as Record<Slot, number>,
          points: { Pine: +(picks.P1 === picks.P2), Ember: +(picks.E1 === picks.E2) },
        })
      }
      p.picks = {}
      transition(s, 'pickResult')
      return
    }
    case 'seen':
      phase('pickResult')
      if (!s.seenResult.includes(me)) s.seenResult.push(me)
      return
    case 'next':
      host()
      phase('turnResult', 'pickResult', 'solved', 'result', 'choose')
      if (s.phase === 'result' || s.phase === 'choose') {
        advance()
      } else if (s.phase === 'solved') {
        if (s.lock === 2) result(s)
        else {
          s.lock++
          resetLock(s)
          transition(s, 'cards')
        }
      } else {
        if (s.phase === 'pickResult')
          ensure(
            devices(s).every(
              (d) => s.seenResult.includes(d) || (!s.matches[s.turn].picks && absent(seen, d, now)),
            ),
            'Wait until everyone has seen the result.',
          )
        if (s.turn === 7) result(s)
        else {
          s.turn++
          startTurn(r)
        }
      }
      return
    case 'finish':
      host()
      phase('result', 'choose')
      confirmed()
      s.lineup = []
      transition(s, 'finish')
      return
    default:
      throw new GameError('Unknown action.')
  }
}
