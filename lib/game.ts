import type { ExtraView } from './collection'
export const slots = ['P1', 'P2', 'E1', 'E2'] as const
export type Slot = (typeof slots)[number]
export type Team = 'Pine' | 'Ember'
export const teams: Team[] = ['Pine', 'Ember']
export const team = (slot: Slot): Team => (slot[0] === 'P' ? 'Pine' : 'Ember')
export function roles(turn: number) {
  const i = [0, 2, 1, 3][turn % 4]
  return { actor: slots[i], guesser: slots[i ^ 1], ref: slots[i ^ 2] }
}
export const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const validCode = (code: string) =>
  code.length === 6 && [...code].every((c) => alphabet.includes(c))

export const games = [
  'Lobby',
  'The MG Marg Hunt',
  'Zoom into Gangtok',
  'The Lost Red Panda',
  'Silent Cinema',
  'Same Wavelength',
  'Café Detectives',
  'The Secret Trail',
  'Suitcase Shuffle',
  'Doodle Relay',
  'Momo Rush',
]
export const themes = [
  'Food or drink',
  'A sign or lettering',
  'A travel detail',
  'Anything from Gangtok',
]
export const value = (id: number) => Math.ceil(id / 4)
export type Find = { id: number; text: string; photo: boolean; rejected?: boolean; reason?: string }
export type Tally = Record<Team, number>
export type Lists = Record<Team, Find[]>
export function huntScore(lists: Lists) {
  const shared = lists.Pine.filter(
    (f) => !f.rejected && lists.Ember.some((e) => e.id === f.id && !e.rejected),
  ).map((f) => f.id)
  const points = (f: Find) => (f.rejected ? 0 : shared.includes(f.id) ? 1 : value(f.id))
  const total = (t: Team) => lists[t].reduce((n, f) => n + points(f), 0)
  return { shared, points, Pine: total('Pine'), Ember: total('Ember') }
}
export type Phase =
  | 'lobby'
  | 'choose'
  | 'caseCards'
  | 'deduce'
  | 'caseClosed'
  | 'trail'
  | 'decode'
  | 'destination'
  | 'study'
  | 'recall'
  | 'relay'
  | 'order'
  | 'roundReveal'
  | 'rules'
  | 'hunt'
  | 'review'
  | 'prepare'
  | 'clock'
  | 'turnResult'
  | 'cards'
  | 'puzzle'
  | 'solved'
  | 'picks'
  | 'pickResult'
  | 'result'
  | 'finish'
export type Game = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
export type Playable = Exclude<Game, 0>
export type Player = { name: string; device: string }
export type Category = 'Everyday' | 'Bollywood'
export type Turn = { points: number; prompt?: string; log: string[] }
export type Match = { picks?: Record<Slot, number>; question: string; points: Tally }
export type PublicState = {
  code: string
  mode: 2 | 4
  people: Partial<Record<Slot, Player>>
  host: string
  ready: string[]
  phase: Phase
  game: Game
  epoch: string
  deadline: number | null
  paused: number | null
  locked: Team[]
  counts: Tally
  lists?: Lists
  category: Category
  turn: number
  second: boolean
  actorReady: boolean
  skipped: boolean
  zoom: Turn[]
  cinema: Turn[]
  lock: number
  read: Slot[]
  draft: string[]
  hint?: string
  wrong: boolean
  solution?: string
  matches: Match[]
  done: Game[]
  lineup: Playable[]
  completed?: Partial<Record<Playable, Tally>>
  extraScore?: Tally
  seenResult: string[]
}
export type View = PublicState & {
  extra?: ExtraView
  me: string
  rev: number
  now: number
  online: string[]
  recoverable: boolean
  disconnected: boolean
  mine: Slot[]
  clues?: string[]
  finds?: Find[]
  cards?: { slot: Slot; text: string }[]
  options?: string[]
  order?: string[]
  note?: string
  question?: string
  choices?: string[]
  lockedCount?: number
  nextPicker?: Slot
  requests?: { pin: string; label: string }[]
  prompt?: string
}
export type Guest = { guest: true; mode: 2 | 4; full: boolean; pin?: string }
export type Payload = Record<string, unknown>
export type Action = (op: string, data?: Payload) => Promise<boolean>
export const nameOf = (s: PublicState, k: Slot) => s.people[k]?.name ?? 'Open seat'
export const devices = (s: PublicState) =>
  Array.from(new Set(Object.values(s.people).map((p) => p.device)))
export const deviceName = (s: PublicState, d: string) =>
  slots
    .filter((k) => s.people[k]?.device === d)
    .map((k) => nameOf(s, k))
    .join(' & ')
export const score = (s: PublicState, t: Team) => {
  const hunt = gamePoints(s, 1, t),
    zoom = gamePoints(s, 2, t),
    cinema = gamePoints(s, 4, t),
    wave = gamePoints(s, 5, t)
  const extra = s.extraScore?.[t] ?? 0
  const total = s.done.reduce<number>((n, g) => n + (g ? savedPoints(s, g, t) : 0), 0)
  return { hunt, zoom, core: hunt + zoom, cinema, wave, extra, total }
}

export function gamePoints(s: PublicState, g: Playable, t: Team) {
  if (g === 1) return s.lists ? huntScore(s.lists)[t] : 0
  if (g === 2 || g === 4)
    return (g === 2 ? s.zoom : s.cinema).reduce(
      (n, r, i) => n + (team(roles(i).actor) === t ? r.points : 0),
      0,
    )
  if (g === 5) return s.matches.reduce((n, m) => n + m.points[t], 0)
  return g === 8 || g === 10 ? (s.extraScore?.[t] ?? 0) : 0
}
export function savedPoints(s: PublicState, g: Playable, t: Team) {
  return s.completed?.[g]?.[t] ?? gamePoints(s, g, t)
}
