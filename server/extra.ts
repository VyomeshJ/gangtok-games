import { randomInt } from 'node:crypto'
import {
  items,
  landmarks,
  reward,
  ink,
  type Album,
  type RoundReveal,
  type Drawing,
} from '../lib/collection'
import { roles, slots, team, teams, type Payload, type Slot, type View } from '../lib/game'
import { cases, destinations, riddles, seeds } from './extraContent'
import { ensure, shuffle, transition, clean } from './common'
import type { Room } from './engine'

type Route = {
  board: number[]
  path: number[]
  clues: string[]
  destination: number
  choices: number[]
  letters: string[]
}
type Tray = { original: number[]; remaining: number[]; choices: number[]; missing: number }
export type ExtraState = {
  files?: number[]
  route?: Route
  tray?: Tray
  album?: Album
  rounds?: RoundReveal[]
}

const indices = (list: unknown[]) => shuffle(list.map((_, i) => i))
function route(): Route {
  const board = indices(landmarks)
  const path = indices(board).slice(0, 4)
  const [first, second, third, last] = path
  const name = (cell: number) => landmarks[board[cell]]
  const horizontal = (cell: number) => (cell % 3 === 0 ? 1 : -1)
  const vertical = (cell: number) => (cell < 3 ? 3 : -3)
  const beside = (cell: number) => (horizontal(cell) === 1 ? 'left' : 'right')
  const sameRow = [0, 1, 2].map((i) => 3 * Math.floor(third / 3) + i).filter((i) => i !== third)
  const sameColumn = [0, 3, 6].map((i) => i + (third % 3)).filter((i) => i !== third)
  const clues = [
    riddles[board[first]],
    'Find the ' + name(second + horizontal(second)) + '. Move one square ' + beside(second) + '.',
    'Look in the same row as the ' +
      name(sameRow[randomInt(2)]) +
      ' and the same column as the ' +
      name(sameColumn[randomInt(2)]) +
      '.',
    'Start at the ' +
      name(last + horizontal(last) + vertical(last)) +
      '. Go one square ' +
      (vertical(last) === 3 ? 'up' : 'down') +
      ', then one square ' +
      beside(last) +
      '.',
  ]
  const choices = indices(destinations).slice(0, 4)
  const destination = choices[randomInt(4)]
  const word = destinations[destination][0]
  const letters = shuffle([...word])
  if (letters.join('') === word) letters.push(letters.shift()!)
  return { board, path, clues, destination, choices, letters }
}
function tray(turn: number): Tray {
  const bag = indices(items)
  const original = bag.splice(0, 6 + Math.floor(turn / 2))
  const missing = original[randomInt(original.length)]
  return {
    original,
    remaining: shuffle(original.filter((x) => x !== missing)),
    missing,
    choices: shuffle([missing, ...bag.slice(0, 3)]),
  }
}
function beginRound({ s, p }: Room, now: number) {
  const extra = p.bags.extra!
  p.picks = {}
  s.hint = undefined
  s.wrong = false
  s.read = []
  if (s.game === 6) transition(s, 'caseCards')
  if (s.game === 8) {
    extra.tray = tray(s.turn)
    transition(s, 'study', now + 12000)
  }
  if (s.game === 10) transition(s, 'order')
}
export function startExtra(r: Room, now: number) {
  const { s, p } = r
  const extra: ExtraState = {}
  p.bags.extra = extra
  if (s.game === 6) extra.files = indices(cases).slice(0, 4)
  if (s.game === 7) {
    extra.route = route()
    transition(s, 'trail')
    return
  }
  if (s.game === 9) {
    const prompts = shuffle([...seeds])
    const chain = () => ({ seed: prompts.pop()!, steps: [] })
    extra.album = { P1: chain(), P2: chain(), E1: chain(), E2: chain() }
    transition(s, 'relay')
    return
  }
  if (s.game === 8 || s.game === 10) s.extraScore = { Pine: 0, Ember: 0 }
  beginRound(r, now)
}

// A step always crosses to the opposite pair, even with two shared phones.
export function author(origin: Slot, step: number) {
  const start = slots.findIndex((_, i) => roles(i).actor === origin)
  return roles(start + step).actor
}
function book(album: Album, player: Slot, step: number) {
  return album[author(player, 4 - step)]
}
export function captains(turn: number): Slot[] {
  return turn % 2 === 0 ? ['P1', 'E1'] : ['P2', 'E2']
}
function waiting(r: Room) {
  const { s, p } = r
  if (s.phase === 'relay')
    return slots.filter((k) => book(p.bags.extra!.album!, k, s.turn).steps.length === s.turn)
  const playing = s.phase === 'recall' ? captains(s.turn) : slots
  return playing.filter((k) => p.picks[k] === undefined)
}
export function extraView(r: Room, v: View, peek: boolean) {
  const { s, p } = r
  const x = p.bags.extra!
  if (s.phase === 'result' || s.phase === 'finish') {
    if (x.rounds) v.extra = { rounds: x.rounds }
    if (x.album) v.extra = { album: x.album }
    if (x.route) v.extra = { clue: destinations[x.route.destination][0] }
    return
  }
  v.extra = {}
  if (x.files) {
    const file = cases[x.files[s.turn]]
    const { title, story, suspects } = file
    v.extra.caseFile = { title, story, suspects }
    const next = v.mine.find((k) => !s.read.includes(k))
    v.cards = slots.flatMap((slot, i) =>
      s.phase !== 'caseCards' || slot === next || (v.mine.includes(slot) && s.read.includes(slot))
        ? [{ slot, text: file.clues[i] }]
        : [],
    )
    if (s.phase === 'caseClosed') v.solution = suspects[file.answer] + ' — ' + file.why
  }
  if (x.route) {
    const { board, path, clues, destination, choices, letters } = x.route
    v.extra.board = board
    v.extra.stamps = path.slice(0, s.turn).map((cell, i) => ({ cell, letter: letters[i] }))
    v.extra.clue = s.turn < 4 ? clues[s.turn] : destinations[destination][1]
    if (s.turn === 4) v.options = choices.map((i) => destinations[i][0])
    if (s.phase === 'destination')
      v.solution = destinations[destination][0] + ' — ' + destinations[destination][2]
  }
  if (s.phase === 'study' && s.paused === null) v.extra.tray = x.tray!.original
  if (s.phase === 'recall') {
    v.extra.tray = x.tray!.remaining
    v.extra.choices = x.tray!.choices
  }
  if (s.phase === 'roundReveal') v.extra.reveal = x.rounds?.at(-1)
  if (['order', 'recall', 'relay'].includes(s.phase)) {
    const left = waiting(r)
    v.nextPicker = left.find((k) => v.mine.includes(k))
    v.lockedCount = (s.phase === 'recall' ? 2 : 4) - left.length
    if (s.phase === 'relay' && v.nextPicker && peek) {
      const chain = book(x.album!, v.nextPicker, s.turn)
      v.extra.input = s.turn === 0 ? chain.seed : chain.steps[s.turn - 1]
    }
  }
}

function validateDrawing(value: unknown): Drawing {
  ensure(
    Array.isArray(value) &&
      value.length >= 1 &&
      value.length <= 80 &&
      value.every(
        (stroke) =>
          typeof stroke === 'string' &&
          Number(stroke[0]) < ink.length &&
          /^[0-9](?:[0-9a-f]{2}(?:[0-9][0-9a-f]|a[0-9a]))+$/.test(stroke),
      ) &&
      value.join('').length <= 6000,
    'Draw something small, then pass it on.',
  )
  return value
}
function reveal(r: Room) {
  const { s, p } = r
  const x = p.bags.extra!
  const round: RoundReveal = { picks: p.picks, points: { Pine: 0, Ember: 0 } }
  if (s.game === 8) {
    const { original, missing } = x.tray!
    round.tray = original
    round.missing = missing
    for (const k of captains(s.turn)) round.points[team(k)] = Number(p.picks[k] === missing)
  } else {
    for (const k of slots) round.points[team(k)] += reward(p.picks, p.picks[k]!)
  }
  for (const t of teams) s.extraScore![t] += round.points[t]
  x.rounds ??= []
  x.rounds.push(round)
  p.picks = {}
  transition(s, 'roundReveal')
}
export function extraAction(
  r: Room,
  mine: Slot[],
  host: boolean,
  now: number,
  op: string,
  a: Payload,
  finish: () => void,
) {
  const { s, p } = r
  const x = p.bags.extra!
  if (op === 'testimony') {
    ensure(s.phase === 'caseCards')
    const k = mine.find((slot) => !s.read.includes(slot))
    ensure(k && k === a.slot)
    s.read.push(k)
    if (s.read.length === 4) transition(s, 'deduce')
    return true
  }
  if (op === 'tip' || op === 'solve') {
    const n = a.choice
    const tip = op === 'tip'
    ensure(['deduce', 'trail', 'decode'].includes(s.phase))
    if (!tip) {
      s.wrong = false
      ensure(mine.includes(roles(s.turn).actor), 'Help the named player choose.', 403)
      ensure(
        typeof n === 'number' &&
          Number.isInteger(n) &&
          n >= 0 &&
          n < (s.phase === 'deduce' ? 5 : s.phase === 'decode' ? 4 : 9),
      )
    }
    if (s.phase === 'deduce') {
      const file = cases[x.files![s.turn]]
      if (tip) s.hint = file.hint
      else if (n !== file.answer) s.wrong = true
      else transition(s, 'caseClosed')
    } else {
      const { board, path, destination, choices } = x.route!
      if (s.phase === 'trail') {
        const target = path[s.turn]
        if (tip)
          s.hint =
            'Try the ' +
            landmarks[board[target]] +
            ' in the ' +
            ['top', 'middle', 'bottom'][Math.floor(target / 3)] +
            ' row.'
        else if (n !== target) s.wrong = true
        else {
          s.turn++
          transition(s, s.turn === 4 ? 'decode' : 'trail')
        }
      } else {
        if (tip) s.hint = 'It starts with ' + destinations[destination][0].slice(0, 2) + '.'
        else if (n !== choices.indexOf(destination)) s.wrong = true
        else transition(s, 'destination')
      }
    }
    if (!tip && !s.wrong) s.hint = undefined
    return true
  }
  if (op === 'passSketch' || op === 'commitChoice') {
    ensure(op === 'passSketch' ? s.phase === 'relay' : s.phase === 'order' || s.phase === 'recall')
    const k = waiting(r).find((slot) => mine.includes(slot))
    ensure(k && k === a.slot)
    if (s.phase === 'relay') {
      const step = s.turn % 2 === 0 ? validateDrawing(a.value) : clean(a.value, 60)
      book(x.album!, k, s.turn).steps.push(step)
      if (!waiting(r).length) {
        if (s.turn === 3) finish()
        else {
          s.turn++
          transition(s, 'relay')
        }
      }
    } else {
      ensure(
        typeof a.choice === 'number' &&
          (s.phase === 'order' ? [0, 1, 2] : x.tray!.choices).includes(a.choice),
      )
      p.picks[k] = a.choice
      if (!waiting(r).length) reveal(r)
    }
    return true
  }
  if (op === 'continueRound') {
    ensure(host, 'Only the host can do that.', 403)
    ensure(['roundReveal', 'caseClosed', 'destination'].includes(s.phase))
    if (s.turn >= 3) finish()
    else {
      s.turn++
      beginRound(r, now)
    }
    return true
  }
  return false
}
