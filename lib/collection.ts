import type { Slot, Tally, Playable } from './game'

export const catalogue: Record<
  Playable,
  { kind: 'Mystery' | 'Teams' | 'Creative'; time: number; hook: string }
> = {
  1: { kind: 'Teams', time: 15, hook: 'Spot small details around you before the other pair does.' },
  2: { kind: 'Teams', time: 15, hook: 'Show a tiny part of a trip photo. Can your partner name it?' },
  3: {
    kind: 'Mystery',
    time: 12,
    hook: 'Combine four clues to open three locks and rescue a souvenir.',
  },
  4: { kind: 'Teams', time: 10, hook: 'Act out a film or a funny everyday moment in silence.' },
  5: { kind: 'Teams', time: 8, hook: 'Guess which of three answers your teammate will pick.' },
  6: { kind: 'Mystery', time: 8, hook: 'Compare witness stories to crack four tiny whodunits.' },
  7: { kind: 'Mystery', time: 5, hook: 'Trace a secret route on a map and decode the destination.' },
  8: { kind: 'Teams', time: 4, hook: 'Study a suitcase for 12 seconds. What disappeared?' },
  9: { kind: 'Creative', time: 8, hook: 'Pass a sketch, guess the picture and see four funny reveals.' },
  10: { kind: 'Teams', time: 5, hook: 'Outguess the table to grab the last plate of momos.' },
}
export const library: Playable[] = [6, 7, 9, 8, 10, 3, 5, 4, 1, 2]
export const minutes = (list: Playable[]) => list.reduce((t, g) => t + catalogue[g].time, 0)

export const landmarks = ['Bell', 'Tent', 'Pine', 'Sun', 'Moon', 'Mug', 'Key', 'Leaf', 'Star']
export const items = [
  'Camera',
  'Backpack',
  'Book',
  'Umbrella',
  'Watch',
  'Banana',
  'Key',
  'Apple',
  'Glasses',
  'Scissors',
  'Mug',
  'Torch',
  'Brush',
  'Headphones',
  'Pencil',
  'Chef hat',
  'Flower',
  'Shell',
]
export const specials = [
  ['Momos', 'Noodles', 'Tea'],
  ['Cake', 'Cookies', 'Tea'],
  ['Croissant', 'Sandwich', 'Tea'],
  ['Momos', 'Soup', 'Tea'],
]
export const menu = [
  { limit: 1, points: 3, note: 'Only you' },
  { limit: 2, points: 2, note: 'Up to two people' },
  { limit: 4, points: 1, note: 'Always enough' },
]
export const ink = ['#123f35', '#c94723', '#2256ac', '#9b4083']
export type Drawing = string[]
export type Chain = { seed: string; steps: (string | Drawing)[] }
export type Album = Record<Slot, Chain>
export type RoundReveal = {
  picks: Partial<Record<Slot, number>>
  points: Tally
  tray?: number[]
  missing?: number
}
export type ExtraView = {
  caseFile?: { title: string; story: string; suspects: string[] }
  board?: number[]
  stamps?: { cell: number; letter: string }[]
  clue?: string
  tray?: number[]
  choices?: number[]
  reveal?: RoundReveal
  rounds?: RoundReveal[]
  input?: string | Drawing
  album?: Album
}
export function reward(picks: RoundReveal['picks'], choice: number) {
  const dish = menu[choice]
  return Object.values(picks).filter((n) => n === choice).length <= dish.limit ? dish.points : 0
}
